#!/bin/bash
set -e
cd "$(dirname "$0")/../.."
if ! test -s native/content/catalog.ski; then
    if ! test -s native-build/bakes/athlete_ski.glb; then
        node scripts/native/bake.mjs
    fi
    if ! test -s native-build/bakes/jiangjunshan_surface.bin; then
        node scripts/native/bake.mjs --terrain
    fi
    python3 scripts/native/content.py embed
fi
exec /Applications/Godot.app/Contents/MacOS/Godot --path native "$@"
