"""Verify a signed snapshot and upload content-addressed objects, then the catalog.

The default is a local audit, with no network writes. Use one publisher per channel.
"""
from pathlib import Path
import argparse
import base64
import hashlib
import json
import re
import subprocess
import tempfile
from content import BUILD, BASE

def verify(raw, public):
    wrapper = json.loads(raw)
    payload = base64.b64decode(wrapper["data"],validate=True)
    with tempfile.TemporaryDirectory() as tmp:
        sig = Path(tmp)/"signature"
        sig.write_bytes(base64.b64decode(wrapper["signature"],validate=True))
        subprocess.run(["openssl","dgst","-sha256","-verify",str(public),
                        "-signature",str(sig)],input=payload,check=True,stdout=subprocess.DEVNULL)
    doc = json.loads(payload)
    if doc["schema"]!=1 or doc["minimum"]>1:
        raise ValueError("Unsupported schema")
    return doc

def audit(folder):
    manifest = folder/"catalog.ski"
    doc = verify(manifest.read_bytes(), BASE/"trust.ski")
    objects = {}
    for digest,size in doc["files"].values():
        if not re.fullmatch("[a-f0-9]{64}",digest):
            raise ValueError("invalid content id")
        path = folder/"objects"/(digest+".ski")
        if path.stat().st_size!=size or hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
            raise ValueError("corrupt: "+digest)
        objects[digest] = path
    return doc,objects

class PrivateOSS:
    def __init__(self,bucket,region,channel):
        if not re.fullmatch("[a-z0-9-]{3,63}",bucket) or not re.fullmatch("[a-z0-9-]+",region):
            raise ValueError("Specify a dedicated bucket and region")
        self.prefix = f"openski/v1/{channel}/"
        self.bucket = bucket
        self.region = region

    def fetch(self,name):
        result = subprocess.run(["ossutil","cat",f"oss://{self.bucket}/{self.prefix}{name}",
                                 "--region",self.region],capture_output=True)
        if result.returncode:
            if b"NoSuchKey" in result.stderr + result.stdout:
                return None
            raise RuntimeError("OSS read failed, check region and read permissions")
        return result.stdout

    def upload(self,name,path,immutable=True):
        args = ["ossutil","api","put-object","--region",self.region,"--bucket",self.bucket,
                "--key",self.prefix+name,"--body",path.resolve().as_uri(),"--object-acl","private",
                "--cache-control","max-age=31536000, immutable" if immutable else "no-cache, max-age=0"]
        if immutable:
            args.append("--forbid-overwrite")
        subprocess.run(args,check=True,stdout=subprocess.DEVNULL)
        if self.fetch(name)!=path.read_bytes():
            raise RuntimeError("object readback failed: "+name)

def publish(folder,remote):
    doc,objects = audit(folder)
    previous = remote.fetch("catalog.ski")
    known = set()
    if previous:
        old = verify(previous,BASE/"trust.ski")
        if old["revision"]>=doc["revision"]:
            raise ValueError("Publish a higher revision, including for rollback")
        known={f[0] for f in old["files"].values()}
    for digest,path in objects.items():
        if digest in known:
            continue
        key="objects/"+path.name
        raw=remote.fetch(key)
        if raw is None:
            remote.upload(key,path)
        elif hashlib.sha256(raw).hexdigest()!=digest:
            raise ValueError("Existing hash object mismatch")
    snapshot = "history/%d.ski"%doc["revision"]
    existing=remote.fetch(snapshot)
    if existing is None:
        remote.upload(snapshot,folder/"catalog.ski")
    elif existing!=(folder/"catalog.ski").read_bytes():
        raise ValueError("revision occupied")
    if remote.fetch("catalog.ski") != previous:
        raise RuntimeError("Channel changed during upload, stopping")
    remote.upload("catalog.ski",folder/"catalog.ski",immutable=False)

if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("revision",type=int)
    cli.add_argument("--bucket")
    cli.add_argument("--region")
    cli.add_argument("--channel",choices=["test","live"],default="test")
    cli.add_argument("--publish",action="store_true")
    args=cli.parse_args()
    folder=BUILD/"releases"/str(args.revision)
    doc,objects=audit(folder)
    if doc["revision"]!=args.revision:
        cli.error("Wrong revision")
    print("Verified",len(objects),"objects in R",doc["revision"])
    if args.publish:
        if not args.bucket or not args.region:
            cli.error("Missing --bucket or --region")
        publish(folder,PrivateOSS(args.bucket,args.region,args.channel))
    else:
        print("Offline audit only. No uploads.")
