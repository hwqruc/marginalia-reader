#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$root/output/macos}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export MACOSX_DEPLOYMENT_TARGET=13.0
export PYINSTALLER_CONFIG_DIR="$work/pyinstaller-cache"
python="${MARGINALIA_PYTHON:-python3}"
arch="$(uname -m)"
app="$out/Marginalia.app"

cd "$root"
npm --prefix frontend run build
"$python" -m PyInstaller --noconfirm --onedir --name marginalia-service --target-architecture "$arch" \
    --exclude-module PIL --exclude-module numpy \
    --paths "$root" --distpath "$work/runtime" --workpath "$work/py" --specpath "$work" \
    --add-data "$root/assets/sample.json:assets" \
    --add-data "$root/assets/reading-as-a-method.pdf:assets" \
    --add-data "$root/frontend/dist:frontend/dist" desktop/service.py

stage="$work/Marginalia.app"
mkdir -p "$stage/Contents/MacOS" "$stage/Contents/Resources" "$work/Marginalia.iconset"
cp desktop/Info.plist "$stage/Contents/Info.plist"
cp LICENSE "$stage/Contents/Resources/LICENSE"
mkdir -p "$stage/Contents/Resources/ThirdPartyNotices"
cp docs/licenses/*.txt frontend/src/studio/csl/NOTICE.md "$stage/Contents/Resources/ThirdPartyNotices/"
mv "$work/runtime/marginalia-service" "$stage/Contents/Resources/service"
swiftc -O -module-cache-path "${MARGINALIA_SWIFT_CACHE:-$work/swift-cache}" -target "$arch-apple-macosx13.0" \
    desktop/Marginalia.swift -o "$stage/Contents/MacOS/Marginalia"
for size in 16 32 128 256 512; do
    magick -background none -density 512 assets/marginalia.svg -resize "${size}x${size}" \
        -strip "PNG32:$work/Marginalia.iconset/icon_${size}x${size}.png"
    doubled=$((size * 2))
    magick -background none -density 512 assets/marginalia.svg -resize "${doubled}x${doubled}" \
        -strip "PNG32:$work/Marginalia.iconset/icon_${size}x${size}@2x.png"
done
"$python" desktop/icon.py "$work/Marginalia.iconset" "$stage/Contents/Resources/Marginalia.icns"
codesign --force --sign - "$stage"
codesign --verify --deep --strict "$stage"
if [[ -e "$app" ]]; then
    echo "Choose an output directory without an existing Marginalia.app: $app" >&2
    exit 1
fi
mv "$stage" "$app"
ditto -c -k --keepParent "$app" "$out/Marginalia-macOS-$arch.zip"
echo "$out/Marginalia-macOS-$arch.zip"
