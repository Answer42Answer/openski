"""Rebuild the local WorldDEM-30 lighting input for the Altay panorama.

python scripts/altay_light.py /tmp/openski-survey
Derived material only. See public/models/CREDITS.md for usage and attribution.
"""
import argparse
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import from_bounds
from scipy.ndimage import map_coordinates


def window(cache, lat, lon):
    name = f"Copernicus_DSM_COG_10_N{lat:02d}_00_E{lon:03d}_00_DEM"
    out = cache / (name + ".npz")
    if not out.exists():
        link = f"https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif"
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="2"):
            with rasterio.open("/vsicurl/" + link) as g:
                win = from_bounds(87.757, 47.572, 88.543, 48.088, g.transform)
                win = win.round_offsets().round_lengths().crop(g.height, g.width)
                mat = g.window_transform(win)
                data = g.read(1, window=win)
                np.savez(out, affine=np.array(mat), data=data)
    with np.load(out) as t:
        return t['data'], t['affine']


def assemble(cache):
    tiles = [[window(cache, lat, lon) for lon in (87, 88)] for lat in (48, 47)]
    dem = np.block([[t[0] for t in row] for row in tiles])
    a, _, x0, _, e, y0, *_ = tiles[0][0][1]
    for j, row in enumerate(tiles):
        for i, (data, matrix) in enumerate(row):
            x = x0 + a * i * tiles[0][0][0].shape[1]
            y = y0 + e * j * tiles[0][0][0].shape[0]
            if not np.allclose(matrix[:6], [a, 0, x, 0, e, y], rtol=0, atol=1e-8):
                raise ValueError("DEM grid alignment changed")
            if not np.all((data > 100) & (data < 6000)):
                raise ValueError("Missing or implausible elevation")

    # Match the 56 km Z11 panorama's pixel-centre convention. Independent
    # fits on every third and fourth survey vertex agreed within half a
    # metre. No offset is applied to playable terrain or the skyline mesh.
    d = np.arange(-28000, 28001, 20)
    x = ((88.15 - x0) + (d + 23.55) / (111320*np.cos(np.deg2rad(47.83)))) / a - .5
    y = ((47.83 - y0) - (d + 25.52) / 111320) / e - .5
    if min(x[0], y[0]) < 0 or x[-1] >= dem.shape[1]-1 or y[-1] >= dem.shape[0]-1:
        raise ValueError("Insufficient panorama coverage")
    dest = cache / 'jiangjunshan'
    dest.mkdir(exist_ok=True)
    with (dest / 'altay_light.f32').open('wb') as out:
        for stripe in np.array_split(y, 22):
            uv = np.broadcast_arrays(stripe[:, None], x[None, :])
            map_coordinates(dem, uv, order=1).astype('<f4').tofile(out)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True, parents=True)
    assemble(args.cache)
