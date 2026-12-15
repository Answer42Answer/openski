"""Test the shipping Godot catalog loader on loopback with a separate cache."""
import functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import tempfile,threading,subprocess,os
from pathlib import Path
from socketserver import TCPServer
from publish import audit
from content import ROOT, BUILD, BASE, KEY, build

build(ROOT/"public",2,KEY,demo=True)
stage = BUILD/"demo/2"
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

class LocalServer(ThreadingHTTPServer):
    def server_bind(self):
        TCPServer.server_bind(self)
        self.server_name,self.server_port=self.server_address
with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
    _, active = audit(stage)
    changed = [x for x in active.values() if not (BASE/"objects"/x.name).exists()]
    assert len(changed)==1
    with LocalServer(("127.0.0.1",0),functools.partial(Handler,directory=str(stage))) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        godot = os.getenv("GODOT","/Applications/Godot.app/Contents/MacOS/Godot")
        def run(mode):
            subprocess.run([godot,"--headless","--path",str(ROOT/"native"),"--script","res://game/test_update.gd",
               "--",tmp+"/","http://127.0.0.1:"+str(server.server_port),mode],check=True,timeout=25)
        raw=changed[0].read_bytes()
        try:
            changed[0].write_bytes(raw[:-1]+b"?")
            run("corrupt")
        finally:
            changed[0].write_bytes(raw)
        run("update")
        server.shutdown()
        run("offline")
        (next((Path(tmp)/"objects").glob("*.ski"))).write_bytes(b"bad")
        run("rollback")
