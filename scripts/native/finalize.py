from pathlib import Path
import plistlib
import subprocess

ios = Path(__file__).resolve().parents[2] / "native-build/ios"
info = ios/"OpenSki/OpenSki-Info.plist"
plist = plistlib.loads(info.read_bytes())
for name in ("NSCameraUsageDescription","NSPhotoLibraryUsageDescription","NSMicrophoneUsageDescription"):
    if not plist.get(name):
        plist.pop(name,None)
info.write_bytes(plistlib.dumps(plist))
archive = next((ios/"OpenSki.xcframework").glob("*simulator/libgodot.a"))
archs = subprocess.check_output(["lipo","-archs",str(archive)],text=True).strip()
print("Simulator:",archs,"| physical iPhone: arm64")
