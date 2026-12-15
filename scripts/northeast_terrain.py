from northeast_sources import cfg, raw
import numpy as np, math, requests, sys, time, io
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import map_coordinates, gaussian_filter


def axis(k, z, size, n):
    lon, lat, _ = cfg[k]
    d = np.linspace(-size / 2, size / 2, n) / 111320
    return (
        (lon + 180 + d / math.cos(math.radians(lat))) / 360 * 2 ** z * 256,
        (1 - np.arcsinh(np.tan(np.deg2rad(lat - d))) / np.pi) * 2 ** (z - 1) * 256,
    )


def world(k):
    return 9000 if k == "jl_beidahu" else 6400


def tiles(k, z):
    x, y = axis(k, z, world(k) if z == 14 else 56000, 2)
    return [
        (z, i, j)
        for i in range(int((x[0] - 2) // 256), int((x[1] + 2) // 256) + 1)
        for j in range(int((y[0] - 2) // 256), int((y[1] + 2) // 256) + 1)
    ]


def path(t):
    return raw / ("%d_%d_%d.png" % t)


def get(t):
    if path(t).exists():
        return
    for i in range(4):
        try:
            base = [
                "https://s3.amazonaws.com/elevation-tiles-prod",
                "https://elevation-tiles-prod.s3.amazonaws.com",
            ][i % 2]
            r = requests.get(base + "/terrarium/%d/%d/%d.png" % t, timeout=30)
            r.raise_for_status()
            assert Image.open(io.BytesIO(r.content)).size == (256, 256)
            path(t).write_bytes(r.content)
            return
        except Exception as ex:
            if i == 3:
                raise RuntimeError(t) from ex
            time.sleep(i + 1)


def dem(k, z, n=None):
    a = tiles(k, z)
    _, i0, j0 = a[0]
    _, i1, j1 = a[-1]
    grid = np.empty(((j1 - j0 + 1) * 256, (i1 - i0 + 1) * 256), "f")
    for t in a:
        _, i, j = t
        x = (i - i0) * 256
        y = (j - j0) * 256
        rgb = np.asarray(Image.open(path(t)).convert("RGB"), dtype="f")
        grid[y : y + 256, x : x + 256] = (
            rgb[:, :, 0] * 256 + rgb[:, :, 1] + rgb[:, :, 2] / 256 - 32768
        )
    # Isolated void pixels in the source extend well below sea level.
    # Interpolate only outliers from neighbours, preserving low valley floors.
    from scipy.ndimage import median_filter

    median = median_filter(grid, size=5)
    bad = (grid < 0) | (np.abs(grid - median) > (23 if z == 14 else 110))
    if bad.any():
        from scipy.ndimage import distance_transform_edt

        grid[bad] = grid[
            tuple(distance_transform_edt(bad, return_distances=False, return_indices=True)[:, bad])
        ]
    x, y = axis(k, z, world(k) if z == 14 else 56000, n or (1025 if z == 14 else 256))
    x -= i0 * 256 + (0.5 if z == 14 else 0)
    y -= j0 * 256 + (0.5 if z == 14 else 0)
    h = map_coordinates(grid, np.meshgrid(y, x, indexing="ij"), order=1)
    assert h.min() > -100 and h.max() < 3000
    return gaussian_filter(h, 1.45) if z == 14 else h


if __name__ == "__main__":
    if "dem" in sys.argv:
        with ThreadPoolExecutor(10) as ex:
            a = sorted({t for k in cfg for z in (14, 11) for t in tiles(k, z)})
            print(len(a), flush=True)
            for i, res in enumerate(ex.map(get, a)):
                if i % 50 == 0:
                    print(i, flush=True)
