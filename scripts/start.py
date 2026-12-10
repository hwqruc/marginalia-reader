#!/usr/bin/env python3
"""Serve the built reader on loopback."""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if not (ROOT / "frontend/dist/index.html").exists():
    raise SystemExit("Build the frontend first with npm --prefix frontend run build.")

import uvicorn

sys.path.insert(0, str(ROOT))
uvicorn.run("backend.main:app", host="127.0.0.1", port=8765, proxy_headers=False,
            access_log=False, log_level=os.environ.get("MARGINALIA_LOG_LEVEL", "warning"))
