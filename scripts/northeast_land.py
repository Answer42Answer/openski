from northeast_sources import cfg, raw
from concurrent.futures import ThreadPoolExecutor
import rasterio, numpy as np
from rasterio.windows import Window


def canopy(k):
    lon, lat, _ = cfg[k]
    dst = raw / k / "worldcover.npz"
    dst.parent.mkdir(exist_ok=True, parents=True)
    if dst.exists():
        return
    try:
        # Read adjacent tiles across three-degree boundaries.
        cover = np.zeros((2400, 2400), "u1")
        col = round((lon + 180) * 12000) - 1200
        row = round((90 - lat) * 12000) - 1200
        for a in range(col // 36000, (col + 2399) // 36000 + 1):
            for b in range(row // 36000, (row + 2399) // 36000 + 1):
                tile = f"N{87-3*b:02d}E{3*a-180:03d}"
                url = f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif"
                with rasterio.Env(
                    GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
                    GDAL_HTTP_MAX_RETRY="2",
                    GDAL_HTTP_TIMEOUT="35",
                ):
                    with rasterio.open("/vsicurl/" + url) as src:
                        i, j = src.index(lon, lat)
                        win = Window(j - 1200, i - 1200, 2400, 2400)
                        window = src.read(1, window=win, boundless=True)
                        cover = np.maximum(cover, window)
                        mat = src.window_transform(win)
        assert np.mean(cover == 0) < 0.02
        np.savez(dst, data=cover, transform=list(mat))
        print(k, round(np.mean(cover == 10), 3), flush=True)
    except Exception as exc:
        raise RuntimeError(k) from exc


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(canopy, cfg))
