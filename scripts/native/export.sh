#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
godot=${GODOT:-/Applications/Godot.app/Contents/MacOS/Godot}
out="$PWD/native-build"
test -s "$out/templates/ios.zip"
test -s native/content/catalog.ski
if [[ -z "${OPENSKI_TEAM:-}" ]]; then echo 'Unsigned local build. Set the Development Team in Xcode for a device.'; fi
mkdir -p "$out/ios"
# Simulator builds use a placeholder. Physical-device signing stays in Xcode.
cat > native/export_presets.cfg <<EOF
[preset.0]
name="iOS"
platform="iOS"
runnable=true
export_filter="all_resources"
include_filter="*.ski,fonts/OFL.txt"
exclude_filter="game/test_*.gd,game/smoke.gd"
export_path="../native-build/ios/OpenSki.ipa"
script_export_mode=2

[preset.0.options]
custom_template/debug="$out/templates/ios.zip"
custom_template/release="$out/templates/ios.zip"
application/export_project_only=true
application/app_store_team_id="${OPENSKI_TEAM:-0000000000}"
application/bundle_identifier="${OPENSKI_BUNDLE:-org.openski.alpine}"
application/short_version="0.2.2"
application/version="4"
application/targeted_device_family=2
application/min_ios_version="16.0"
storyboard/image_scale_mode=1
EOF
"$godot" --headless --path native --import
"$godot" --headless --path native --export-${BUILD_KIND:-debug} iOS "$out/ios/OpenSki.ipa"
test -f "$out/ios/OpenSki.xcodeproj/project.pbxproj"
# 4.7.2 ships a simulator archive labelled universal that can contain only x86_64.
python3 scripts/native/finalize.py
