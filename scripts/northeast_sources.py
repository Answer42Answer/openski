from pathlib import Path
import requests, json, time, concurrent.futures, sys, math

raw = Path("raw_data/northeast")
cfg = {
    "hl_yabuli": (128.435183, 44.772867, 2.35),
    "hl_jihua": (127.247727, 45.61573, 1.45),
    "jl_beidahu": (126.617866, 43.411553, 3.65),
    "jl_songhuahu": (126.613799, 43.672966, 2.45),
    "jl_wanfeng": (125.949002, 41.643847, 2.3),
    "jl_changbaishan_wanda": (127.49283, 42.101148, 2.05),
    "jl_changbaishan_luneng": (127.516176, 41.96085, 1.23),
    "jl_miaoxiangshan": (125.885298, 43.954101, 1.45),
    "jl_lianhuashan": (125.731583, 43.85848, 1.38),
    "ln_dongbeiya": (123.720802, 42.038521, 1.4),
}


def save(k, kind):
    lon, lat, d = cfg[k]
    file = raw / (k + "." + kind + ".json")
    if file.exists():
        return
    x = d / 111.32 / math.cos(math.radians(lat))
    y = d / 111.32
    bbox = f"{lat-y:.6f},{lon-x:.6f},{lat+y:.6f},{lon+x:.6f}"
    for i in range(4):
        if file.exists():
            return
        try:
            if kind in ("osm", "poi"):
                query = f'[out:json][timeout:50][bbox:{bbox}];(way["piste:type"];way["aerialway"];node["aerialway"];way["highway"];way["waterway"];way["building"];way["natural"="water"];);out geom;'
                if kind == "poi":
                    query = (
                        f"[out:json][timeout:35][bbox:{bbox}];("
                        'node["natural"="peak"]["name"];node["tourism"="hotel"]["name"];'
                        'node["amenity"~"^(cafe|restaurant)$"]["name"];'
                        'node["shop"="ski"]["name"];node["tourism"="viewpoint"]["name"];'
                        'node["tourism"="information"]["name"];);out;'
                    )
                url = [
                    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
                    "https://overpass-api.de/api/interpreter",
                ][i % 2]
                params = {"data": query}
            else:
                url = "https://earth-search.aws.element84.com/v1/search"
                params = {
                    "collections": "sentinel-2-l2a",
                    "bbox": f"{lon-.01},{lat-.01},{lon+.01},{lat+.01}",
                    "datetime": "2025-12-01T00:00:00Z/2026-02-28T23:59:59Z",
                    "limit": 100,
                }
            r = requests.get(
                url,
                params=params,
                timeout=35,
                headers={"User-Agent": "OpenSki/1.0 (+https://github.com/Answer42Answer/openski)"},
            )
            r.raise_for_status()
            data = r.json()
            if "remark" in data or (
                kind != "poi" and not data.get("elements", data.get("features"))
            ):
                raise ValueError(str(data)[:120])
            file.write_bytes(r.content)
            print(k, kind, len(r.content), url, flush=True)
            return
        except Exception as ex:
            print(k, kind, str(ex)[:170], flush=True)
            time.sleep(i + 1)
    if kind == "poi":
        print(k, "optional point layer not available, keeping mapped ways and stations")
        return
    raise RuntimeError((k, kind))


if __name__ == "__main__":
    raw.mkdir(exist_ok=True, parents=True)
    for kind in sys.argv[1:]:
        with concurrent.futures.ThreadPoolExecutor(2 if kind in ("osm", "poi") else 4) as ex:
            list(ex.map(lambda k: save(k, kind), cfg))
