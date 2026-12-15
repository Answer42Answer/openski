"""Derive a winter land-cover field from Sentinel-2 L2A reflectances.

Run from the repository root, with numpy scipy pyproj rasterio installed.
python scripts/build_winter_cover.py /tmp/openski-survey
Only the scalar material mask ships. No natural-colour imagery, camera
lighting, elevation, collision samples or piste boundaries are written.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates

SOURCES = {
    "baiyun": ("S2B_45TWJ_20250127_0_L2A", 32645),
    "silkroad": ("S2B_45TWJ_20250127_0_L2A", 32645),
    "tianchi": ("S2B_45TWJ_20250127_0_L2A", 32645),
    "koktokay": ("S2B_45TYN_20250203_0_L2A", 32645),
    "qinggeli": ("S2B_45TYM_20250203_0_L2A", 32645),
    "jikepulin": ("S2B_45UWP_20250127_0_L2A", 32645),
    "nalati": ("S2B_44TQP_20250110_0_L2A", 32644),
    "sayram": ("S2B_44TNQ_20250212_0_L2A", 32644),
    "kunlun": ("S2B_44SLF_20250202_0_L2A", 32644),
    "shennongjia": ("S2C_49RDQ_20250129_0_L2A", 32649),
    "jiangjunshan": ("S2B_45UWP_20250206_0_L2A", 32645),
}
SOUTH = "S2B_45TWN_20250127_0_L2A"
STEP = 10
BANDS = dict(green="B03", nir="B08", swir16="B11", scl="SCL")


def read_band(cache, item, band, cx, cy, reach):
    path = cache / (item + "-" + band + ".npz")
    if not path.exists():
        import rasterio
        from rasterio.windows import Window

        _, tile, date, _, _ = item.split("_")
        root = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs"
        url = f"{root}/{tile[:2]}/{tile[2]}/{tile[3:]}/{date[:4]}/{int(date[4:6])}/{item}/{BANDS[band]}.tif"
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='2'):
            with rasterio.open("/vsicurl/" + url) as src:
                r, c = src.index(cx, cy)
                extent = round(reach / src.res[0])
                if item == SOUTH:
                    # Only a narrow strip of this scene is needed.
                    top = round(4100/src.res[0])
                    win = Window(c-extent, r+top, 2*extent, extent-top)
                else:
                    win = Window(c-extent, r-extent, 2*extent, 2*extent)
                mat = src.window_transform(win)
                grid = src.read(1, window=win, boundless=True)
                np.savez(path, data=grid, transform=list(mat))
    return np.load(path)


def align_bands(cache, resort, regular=False):
    item, epsg = SOURCES[resort]
    root = Path("public/data/resorts") / resort
    meta = json.loads((root / 'terrain_meta.json').read_text())
    lon, lat = meta["originLon"], meta["originLat"]
    project = Transformer.from_crs(4326, epsg, always_xy=True).transform
    centre = project(lon, lat)
    cache = cache / resort
    wide = resort == 'jiangjunshan'
    size, reach = (2048, 17300) if wide else (1360, 7000)
    if wide:
        cache = cache / 'wide'
    cache.mkdir(exist_ok=True, parents=True)
    # Same local metric frame as build_xinjiang_atlas_and_resorts.py.
    delta = (np.arange(size) + .5 - size/2)*STEP
    if regular and wide:
        size=2880
        delta = (np.arange(size) + .5 - size/2)*STEP
    if wide and not regular:
        # Centre is a 10 m grid through the whole ski area. Gradually
        # widen samples to 35 m at the edge of the horizon. The inverse
        # in WinterCover.ts has continuous scale at the two transitions.
        delta += np.sign(delta)*np.maximum(0,abs(delta)-5120)**2/4096
    delta /= 111320
    x, z = np.meshgrid(lon + delta/np.cos(np.deg2rad(lat)), lat-delta)
    east, north = project(x, z)

    def align(name, scene=item):
        chunk = read_band(cache, scene, name, *centre, reach)
        a, _, c, _, e, f = chunk["transform"][:6]
        coords = [(north-f)/e-.5, (east-c)/a-.5]
        data=chunk["data"].astype('f')
        base=map_coordinates(data, coords, order=0 if name=='scl' else 1)
        if wide and not regular and name!='scl':
            # Prefilter before minification where adjacent samples are
            # farther apart than a Sentinel pixel.
            footprint=1+np.maximum(0,abs(np.arange(size)-size/2+.5)*STEP-5120)/2048
            mix=np.clip((np.maximum(footprint[:, None],footprint[None, :])*STEP/a-1)/2.35,0,1)
            coarse=map_coordinates(gaussian_filter(data,1.25),coords,order=1)
            base+=(coarse-base)*mix
        return base

    # Ratios avoid imprinting the sun direction onto the in-game materials.
    # Earth Search scenes selected here have the BOA offset already applied.
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(2) as pool:
        green, nir, swir, scl = pool.map(align, BANDS)
        if wide:
            # Neighbouring MGRS tile. Blend within the actual overlap in
            # projected coordinates. Do not interpolate classification codes.
            strip = np.clip((centre[1]-north-5350)/2120,0,1).astype('f')
            strip *= strip*(3-2*strip)
            for name, target, source in zip(BANDS, (green,nir,swir,scl),
                                            pool.map(lambda key: align(key, SOUTH), BANDS)):
                weight=(strip>.5) if name=='scl' else strip
                target += (source-target)*weight
    return green,nir,swir,scl


def build(cache, resort):
    item = SOURCES[resort][0]
    root = Path("public/data/resorts") / resort
    wide = resort == "jiangjunshan"
    green,nir,swir,scl = align_bands(cache, resort)
    size=len(green)
    valid = ~np.isin(scl, [0, 1, 8, 9, 10]) & (green > 100)
    if valid[size//2-420:size//2+420, size//2-420:size//2+420].mean() < .94:
        raise ValueError(f"insufficient central coverage for {resort}")
    ndsi = (green-swir)/np.maximum(1, green+swir)
    canopy = (nir-green)/np.maximum(1, nir+green)
    # Keep only high spatial frequencies of reflectance, rejecting broad
    # changes in slope illumination. These are artistic weights, not a
    # quantitative fractional snow cover product.
    detail = np.log(np.maximum(700, .67*green+.33*nir))
    scatter = np.clip(gaussian_filter(detail, 2.15)-detail, -.27, .49)
    # In sparsely snow-covered deserts, forests and partly frozen lake
    # basins the same index saturates over whole valleys. Preserve local
    # soil/canopy contrast and let aspect control the remaining snow.
    if resort in ("kunlun", "shennongjia", "sayram"):
        bare = np.clip(.34-.42*ndsi+.27*canopy+.81*scatter,0,.82)
    else:
        bare = np.clip((.905-ndsi)*2.72 + .48*canopy + scatter*.74, 0, 1)
    if wide:
        # Bright snow has very little SWIR reflectance. In the February
        # Altay scene, log brightness alone picks up the shaded side of
        # every ridge, adding a second, fixed shadow to the moving sun.
        # Use the spectral estimate over snow and keep high local contrast
        # only where asphalt, rooftops and bare ground dominate the pixel.
        micro = gaussian_filter(detail, 1.05)-detail
        lines = gaussian_filter(detail, 4.5)-detail
        snow = np.clip((ndsi-.76)/.12, 0, 1)
        ground = np.clip((.895-ndsi)*2.58+.57*canopy, 0, 1)
        # The slope of log radiance in the direction of the solar ray
        # distinguishes a ridge (+) from a hollow (-). For an even plane
        # this term vanishes regardless of its brightness. Restrict it to
        # continuous snow to avoid halos along roads and cloud boundaries.
        # Use the ground distance between centres in the non-linear atlas.
        q = (np.arange(size, dtype='f')+.5-size/2)*STEP
        axis = q + np.sign(q)*np.maximum(0, np.abs(q)-5120)**2/4096
        south,east = np.gradient(gaussian_filter(detail,.73), axis, axis)
        az = np.deg2rad(162.5)
        curve = (np.sin(az)*east - np.cos(az)*south)*STEP
        snow_only = gaussian_filter(((scl==11)&valid).astype('f'),1.36)
        openness = np.tanh(curve*7.6)*np.clip(6*(snow_only-.83),0,1)
        grain = (.126+.66*micro+.052*lines+2.12*np.maximum(.927-ndsi, 0)
                 +.10*canopy-.126*openness)
        bare = np.clip(np.maximum(ground+.54*lines*(1-snow), snow*np.clip(grain, 0, .78)), 0, 1)
    if bare.std()<.035:
        raise ValueError(f"no spatial variation in {resort}")
    valid = gaussian_filter(valid.astype('f'), 1.2)
    mask = np.clip(np.rint(31*bare),0,31).astype('u1')
    # Reserve 0 for missing data. The first bit pattern after zero denotes
    # clean snow, 255 denotes exposed ground. Preserve a soft validity ramp.
    result = np.rint((mask.astype('f')*8 + 7)*valid).astype('u1')
    binary = gzip.compress(result.tobytes(), compresslevel=9, mtime=0)
    (root / "winter_cover.bin").write_bytes(binary)
    print(resort, item, "valid",round(float(valid.mean()),4),
          "percentiles",np.round(np.percentile(bare,[10,50,80,95,99]),3), "bytes",len(binary))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache",type=Path)
    parser.add_argument("resorts",nargs="*")
    args = parser.parse_args()
    args.cache.mkdir(exist_ok=True,parents=True)
    failed = []
    for name in args.resorts or SOURCES:
        try:
            build(args.cache, name)
        except (OSError, ValueError) as e:
            print(name, e)
            failed.append(name)
    if failed:
        raise RuntimeError(f"failed sites {failed}")
