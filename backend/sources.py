"""Shared PDF source anchors and the non-destructive v3 migration."""

import hashlib
import json
import unicodedata

from .store import now


def normalize_quote(value):
    return " ".join(unicodedata.normalize("NFC", value).split())


def put_anchor(db, paper, source):
    quote = normalize_quote(source["quote"])
    page = source["page"]
    pages = db.execute("SELECT pages FROM papers WHERE id = ?", (paper,)).fetchone()
    if not pages or not 1 <= page <= pages[0] or not quote:
        raise ValueError("Invalid source page or quotation")
    rects = source["rects"]
    geometry = [[round(rect[key], 4) for key in ("x", "y", "w", "h")] for rect in rects]
    identity = [paper, page, quote, geometry]
    key = hashlib.sha256(json.dumps(identity, ensure_ascii=False).encode()).hexdigest()
    candidates = [row for row in db.execute(
        "SELECT id,quote,rects FROM source_anchors WHERE paper=? AND page=?", (paper,page))
        if normalize_quote(row["quote"]) == quote]
    if len(candidates) == 1:
        candidate = candidates[0]
        if not rects or not json.loads(candidate["rects"]):
            key = candidate["id"]
    timestamp = now()
    db.execute("""INSERT INTO source_anchors (id,paper,page,quote,rects,context,translation,printed_page,created,updated)
        VALUES (?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT (id) DO UPDATE SET
          rects = CASE WHEN source_anchors.rects = '[]' THEN excluded.rects ELSE source_anchors.rects END,
          context = CASE WHEN source_anchors.context = '' THEN excluded.context ELSE source_anchors.context END,
          translation = CASE WHEN source_anchors.translation = '' THEN excluded.translation ELSE source_anchors.translation END,
          updated = excluded.updated""",
        (key,paper,page,source["quote"],json.dumps(rects),source.get("context",""),
         source.get("translation",""),source.get("printed_page",""),timestamp,timestamp))
    return key


def source_dict(row):
    return {**dict(row), "rects":json.loads(row["rects"]), "pdf_hash":row["paper"]}


def link_annotation(db, paper, note):
    if note["page"] and note["quote"].strip():
        anchor = put_anchor(db, paper, note)
        db.execute("INSERT OR REPLACE INTO annotation_sources VALUES (?,?)", (note["id"],anchor))
        return anchor
    db.execute("DELETE FROM annotation_sources WHERE note = ?", (note["id"],))
    return None


def migrate(db):
    db.execute("BEGIN IMMEDIATE")
    statements = (
        """CREATE TABLE IF NOT EXISTS source_anchors (
            id TEXT PRIMARY KEY, paper TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            page INTEGER NOT NULL CHECK(page > 0), quote TEXT NOT NULL, rects TEXT NOT NULL,
            context TEXT NOT NULL, translation TEXT NOT NULL, printed_page TEXT NOT NULL,
            created TEXT NOT NULL, updated TEXT NOT NULL
        )""",
        "CREATE INDEX IF NOT EXISTS anchor_paper_page ON source_anchors (paper,page)",
        """CREATE TABLE IF NOT EXISTS annotation_sources (
            note TEXT PRIMARY KEY REFERENCES annotations(id) ON DELETE CASCADE,
            anchor TEXT NOT NULL REFERENCES source_anchors(id) ON DELETE CASCADE
        )""",
        """CREATE TABLE IF NOT EXISTS knowledge_items (
            id TEXT PRIMARY KEY, kind TEXT NOT NULL, paper TEXT REFERENCES papers(id) ON DELETE CASCADE,
            data TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL
        )""",
        "CREATE INDEX IF NOT EXISTS knowledge_kind_paper ON knowledge_items (kind,paper)",
        """CREATE TABLE IF NOT EXISTS knowledge_sources (
            item TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
            anchor TEXT NOT NULL REFERENCES source_anchors(id) ON DELETE CASCADE,
            PRIMARY KEY(item,anchor)
        )""",
        """CREATE TABLE IF NOT EXISTS knowledge_links (
            from_id TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
            to_id TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
            relation TEXT NOT NULL, origin TEXT NOT NULL, explicit INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY(from_id,to_id)
        )""",
    )
    for statement in statements:
        db.execute(statement)
    for row in db.execute("SELECT paper,data FROM annotations"):
        annotation = json.loads(row["data"])
        if annotation.get("page",0) > 0 and annotation.get("quote","").strip():
            link_annotation(db,row["paper"],annotation)
    db.execute("PRAGMA user_version = 3")
