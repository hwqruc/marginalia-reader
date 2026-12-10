"""Assemble the PNG-backed ICNS representations supported by current macOS."""
import struct
import sys
from pathlib import Path

directory, output = map(Path, sys.argv[1:])
types = {
    "16x16": "icp4", "16x16@2x": "ic11",
    "32x32": "icp5", "32x32@2x": "ic12",
    "128x128": "ic07", "128x128@2x": "ic13",
    "256x256": "ic08", "256x256@2x": "ic14",
    "512x512": "ic09", "512x512@2x": "ic10",
}
records = []
for size, kind in types.items():
    image = (directory / f"icon_{size}.png").read_bytes()
    records.append(struct.pack(">4sI", kind.encode(), len(image) + 8) + image)
body = b"".join(records)
output.write_bytes(struct.pack(">4sI", b"icns", len(body) + 8) + body)
