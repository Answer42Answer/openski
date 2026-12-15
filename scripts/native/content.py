"""Build signed, immutable, data-only OpenSki bundles. No cloud credentials in the client."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / "native-build"
BASE = ROOT / "native/content"
BAKES = BUILD / "bakes"
TEXTURES = ("snow_01", "snow_02", "aerial_rocks_02", "winter_light", "shell_folds")
DISTRICTS = ("jiangjunshan", "jl_beidahu", "jl_songhuahu")
MODELS = ("athlete_ski", "athlete_snowboard", "npc_ski", "npc_snowboard", "pine_larch", "gondola_pro", "lift_pylon",
          "lift_terminal", "resort_chalet", "base_lodge", "summit_lodge", "chairlift_pro")
CORE = ("heightmap.bin", "terrain_meta.json", "resort_data.json", "city_data.json",
        "terrain_splat.png", "outer_vista_dem.bin", "outer_vista_meta.json",
        "winter_cover.bin", "slopes.jpg", "ridge_mesh.bin")
OPTIONAL = ("sources.json", "valley_streets.json")
KEY = BUILD / "secrets" / "development.pem"


def encode(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def sign(data, key):
    signature = subprocess.check_output(["openssl", "dgst", "-sha256", "-sign", str(key)], input=data)
    return encode({"data": base64.b64encode(data).decode(), "signature": base64.b64encode(signature).decode()})


def store(path, raw):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    tmp.write_bytes(raw)
    tmp.replace(path)


def validate(meta, trails, elev):
    n = meta["gridSize"]
    if not 2 <= n <= 2049 or len(elev) != 2*n*n or not 100 < meta["worldSize"] <= 100000:
        raise ValueError("Invalid DEM shape")
    if not trails["trails"]:
        raise ValueError("No trails")
    for t in trails["trails"]:
        if len(t["points"]) < 2 or not 1 <= t["width"] <= 400:
            raise ValueError(t["name"])
        for x, y, z, *_ in t["points"]:
            if not max(abs(x), abs(z)) <= meta["worldSize"]/2 or not abs(y) < 10000:
                raise ValueError((t["name"], x, y, z))


def build(source, revision, key, embed=False, url="", demo=False):
    if not key.is_file():
        if key != KEY or not embed:
            raise ValueError("Missing signing key. First create a local base build.")
        key.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        subprocess.run(["openssl", "genrsa", "-out", str(key), "2048"], check=True)
        key.chmod(0o600)
    pub = subprocess.check_output(["openssl", "rsa", "-in", str(key), "-pubout"], stderr=subprocess.DEVNULL)
    dest = BASE if embed else BUILD / ("demo" if demo else "releases") / str(revision)
    if not embed:
        if (BASE / "trust.ski").read_bytes() != pub:
            raise ValueError("Signing identity differs from bundled public key")
        if (dest / "catalog.ski").exists() and not demo:
            raise ValueError("Immutable revision already built")
    if url and (not url.startswith("https://") or "@" in url or "?" in url):
        raise ValueError("Use an HTTPS origin without credentials")
    files = {}
    def put(name, raw):
        digest = hashlib.sha256(raw).hexdigest()
        if len(raw) > 32*1024*1024:
            raise ValueError(name)
        store(dest / "objects" / (digest + ".ski"), raw)
        files[name] = [digest, len(raw)]

    registry = json.loads((source / "data/china_atlas.json").read_bytes())["activeResorts"]
    ids = set()
    for entry in registry:
        rid = entry["id"]
        if not re.fullmatch("[a-z0-9_]{1,64}", rid) or rid in ids:
            raise ValueError(rid)
        ids.add(rid)
        folder = source / "data/resorts" / rid
        data = {name:(folder/name).read_bytes() for name in CORE+OPTIONAL if name in CORE or (folder/name).is_file()}
        for part in ("surface.bin", "footprints.json"):
            data[part] = (BAKES / (rid+"_"+part)).read_bytes()
        trails = json.loads(data["resort_data.json"])
        validate(json.loads(data["terrain_meta.json"]), trails, data["heightmap.bin"])
        if demo and rid == "jiangjunshan":
            trails["trails"][0]["name"] += " · 本地联调"
            data["resort_data.json"] = encode(trails)
        for name, raw in data.items():
            put(rid + "/" + name, raw)
    for part in ("china_relief_albedo.webp","china_relief_mask_2k.png","china_relief_meta.json"):
        put("atlas/"+part,(source/"data"/part).read_bytes())
    for tex in TEXTURES:
        name = "textures/" + tex + ".jpg"
        put(name, (source / name).read_bytes())
    meshes = {"models/"+model+".glb": (BAKES if model.startswith("athlete_") else source / "models") / (model+".glb")
              for model in MODELS}
    for rid in DISTRICTS:
        if rid in ids:
            for part in ("aprons.bin", "views.json"):
                put(rid+"/"+part, (BAKES / (rid+"_"+part)).read_bytes())
            meshes[rid+"/landmarks.glb"] = BAKES / (rid+"_landmarks.glb")
    for model, path in meshes.items():
        raw = path.read_bytes()
        if raw[:4]!=b"glTF":
            raise ValueError(model)
        length = int.from_bytes(raw[12:16], "little")
        header = json.loads(raw[20:20+length])
        if any("uri" in item for kind in ("buffers","images") for item in header.get(kind, [])):
            raise ValueError("External GLB references are not supported")
        put(model, raw)
    put("audio/alpine_groove.mp3", (source/"audio/bgm/alpine_groove.mp3").read_bytes())
    catalog = encode(dict(schema=1, revision=revision, minimum=1, resorts=registry, files=files))
    if embed:
        store(BASE/"trust.ski", pub)
        store(BASE/"origin.ski", url.rstrip("/").encode())
        active = {a[0] for a in files.values()}
        for old in (BASE/"objects").glob("*.ski"):
            if old.stem not in active and re.fullmatch("[a-f0-9]{64}",old.stem):
                old.unlink()
    store(dest/"catalog.ski", sign(catalog, key))
    print(dest, len(ids), "resorts", len(files), "files",sum(i[1] for i in files.values()),"bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["embed","release","demo"])
    parser.add_argument("--revision", type=int, default=1)
    parser.add_argument("--source", type=Path, default=ROOT/"public")
    parser.add_argument("--key",type=Path,default=Path(os.environ.get("OPENSKI_SIGNING_KEY",KEY)))
    parser.add_argument("--origin", default="")
    args=parser.parse_args()
    if args.revision < 1 or args.revision >= 2**53:
        parser.error("invalid revision")
    build(args.source,args.revision,args.key,args.mode=="embed",args.origin,args.mode=="demo")
