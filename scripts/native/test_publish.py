from publish import publish
from content import BASE, BUILD

class InMemory:
    def __init__(self):
        self.objects = {}
        self.changes = []
    def fetch(self,name):
        return self.objects.get(name)
    def upload(self,name,path,immutable=True):
        assert not immutable or name not in self.objects
        self.objects[name]=path.read_bytes()
        self.changes.append(name)

remote=InMemory()
publish(BASE,remote)
assert remote.changes[-1]=="catalog.ski"
remote.changes.clear()
publish(BUILD/"demo/2",remote)
assert len(remote.changes)==3 and remote.changes[0].startswith("objects/")
assert remote.changes[1:]==["history/2.ski","catalog.ski"]
try:
    publish(BASE,remote)
except ValueError as exc:
    assert "higher revision" in str(exc)
else:
    raise AssertionError("revision downgrade accepted")
print("PASS incremental publish, history, commit ordering and replay rejection")
