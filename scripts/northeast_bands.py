"""Pin the cloud-screened Sentinel-2 L2A scenes chosen from Earth Search."""
from northeast_sources import cfg, raw
from build_winter_cover import read_band
from pyproj import Transformer
from concurrent.futures import ThreadPoolExecutor

scenes = {
    "hl_jihua": "S2B_52TCR_20251205_0_L2A",
    "hl_yabuli": "S2B_52TDQ_20260203_0_L2A",
    "jl_beidahu": "S2B_51TYJ_20260104_0_L2A",
    "jl_songhuahu": "S2B_51TYJ_20260104_0_L2A",
    "jl_lianhuashan": "S2C_51TYJ_20260102_0_L2A",
    "jl_miaoxiangshan": "S2C_51TYJ_20260102_0_L2A",
    "jl_changbaishan_luneng": "S2C_52TCM_20260106_0_L2A",
    "jl_changbaishan_wanda": "S2C_52TCM_20260106_0_L2A",
    "jl_wanfeng": "S2B_52TBM_20260104_0_L2A",
    "ln_dongbeiya": "S2A_51TWG_20260104_0_L2A",
}


def scene(k):
    item = scenes[k]
    centre = Transformer.from_crs(4326, 32600 + int(item[4:6]), always_xy=True).transform(
        *cfg[k][:2]
    )
    d = raw / k
    d.mkdir(exist_ok=True, parents=True)
    read_band(d, item, "scl", *centre, 7000)


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(scene, cfg))
