import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.environ.get("MARGINALIA_DATA_DIR", ROOT / "data")).expanduser()
PDF_DIR = DATA / "pdf"
ID_PATTERN = re.compile(r"[a-f0-9]{64}")

DEFAULT_SETTINGS = {"language": "en", "target": "Simplified Chinese", "theme": "light",
                    "auto": True, "style": "academic", "base": "", "model": "",
                    "temperature": 0.2, "tokens": 1800, "timeout": 35, "prompt": ""}


def now():
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def db():
    connection = sqlite3.connect(DATA / "library.sqlite3", timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def init():
    PDF_DIR.mkdir(parents=True, exist_ok=True, mode=0o700)
    with db() as connection:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.executescript("""
            CREATE TABLE IF NOT EXISTS papers (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL DEFAULT '',
                year TEXT NOT NULL DEFAULT '', doi TEXT NOT NULL DEFAULT '',
                folder TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]',
                favorite INTEGER NOT NULL DEFAULT 0, page INTEGER NOT NULL DEFAULT 1,
                pages INTEGER NOT NULL, added TEXT NOT NULL, opened TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'unread', filename TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS annotations (
                id TEXT PRIMARY KEY, paper TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
                data TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS annotations_paper ON annotations (paper);
            CREATE TABLE IF NOT EXISTS preferences (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS cache (id TEXT PRIMARY KEY, value TEXT NOT NULL, created TEXT NOT NULL);
            PRAGMA user_version = 1;
        """)
    os.chmod(DATA / "library.sqlite3", 0o600)
    if os.environ.get("MARGINALIA_SKIP_SAMPLE") != "1":
        seed()


def seed():
    manifest = json.loads((ROOT / "assets" / "sample.json").read_text())
    file = ROOT / "assets" / "reading-as-a-method.pdf"
    target = PDF_DIR / f"{manifest['paper']['id']}.pdf"
    with db() as connection:
        if connection.execute("SELECT 1 FROM papers WHERE id = ?", (manifest["paper"]["id"],)).fetchone():
            return
        if not target.exists():
            target.write_bytes(file.read_bytes())
        add_paper(connection, manifest["paper"])
        connection.executemany("INSERT INTO annotations VALUES (?, ?, ?)",
                               [(note["id"], manifest["paper"]["id"], json.dumps(note)) for note in manifest["notes"]])


def add_paper(connection, paper):
    connection.execute("""
        INSERT OR IGNORE INTO papers (id, title, author, year, doi, folder, tags, pages, filename, added, opened, status)
        VALUES (:id, :title, :author, :year, :doi, :folder, :tags, :pages, :filename, :added, :opened, :status)
    """, {**paper, "tags": json.dumps(paper.get("tags", [])), "added": now(), "opened": now(),
          "status": paper.get("status", "unread")})


def paper_dict(row):
    return {**dict(row), "tags": json.loads(row["tags"]), "favorite": bool(row["favorite"])}


def preferences(connection):
    row = connection.execute("SELECT data FROM preferences WHERE id = 1").fetchone()
    return {**DEFAULT_SETTINGS, **(json.loads(row[0]) if row else {})}
