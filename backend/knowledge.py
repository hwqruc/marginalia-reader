"""Typed entry and relationship API for the local research workspaces."""

import json
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from .sources import put_anchor, source_dict
from .store import ID_PATTERN, db, now

router = APIRouter(prefix="/api/knowledge")
Kind = Literal["node","question","evidence","project","proposition","template"]
Origin = Literal["user","author","ai"]
EVIDENCE_ROLES = {"supports","challenges","theory","method","definition","qualifies","background","pending"}
NODE_ROLES = {"raises","explains","supports","verifies","qualifies","rebuts","derives","extends"}


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Rectangle(Input):
    x: float = Field(ge=0,le=1)
    y: float = Field(ge=0,le=1)
    w: float = Field(gt=0,le=1)
    h: float = Field(gt=0,le=1)


class Source(Input):
    paper: str = Field(pattern=ID_PATTERN.pattern, min_length=64, max_length=64)
    page: int = Field(ge=1)
    quote: str = Field(min_length=1,max_length=18000)
    rects: list[Rectangle] = Field(default_factory=list,max_length=500)
    context: str = Field(default="",max_length=1800)
    translation: str = Field(default="",max_length=30000)
    printed_page: str = Field(default="",max_length=64)


class Entry(Input):
    id: UUID
    kind: Kind
    paper: str | None = Field(default=None,min_length=64,max_length=64,pattern=ID_PATTERN.pattern)
    title: str = Field(default="",max_length=500)
    text: str = Field(default="",max_length=30000)
    category: str = Field(default="",max_length=100)
    status: str = Field(default="",max_length=40)
    origin: Origin = "user"
    edited: bool = False
    verification: Literal["manual","verified","unverified"] = "manual"
    unverified_quote: str = Field(default="",max_length=3000)
    generation_key: str = Field(default="",max_length=64)
    answer: str = Field(default="",max_length=30000)
    ai_turns: list[dict[Literal["question","response"],str]] = Field(default_factory=list,max_length=30)
    context: str = Field(default="",max_length=4000)
    conditions: str = Field(default="",max_length=4000)
    limits: str = Field(default="",max_length=4000)
    tags: list[str] = Field(default_factory=list,max_length=40)
    x: float = Field(default=24,ge=0,le=20000)
    y: float = Field(default=24,ge=0,le=20000)
    order: int = Field(default=0,ge=0,le=1000000)
    collapsed: bool = False
    anchors: list[str] = Field(default_factory=list,max_length=60)
    sources: list[Source] = Field(default_factory=list,max_length=12)


class Link(Input):
    from_id: UUID
    to_id: UUID
    relation: str = Field(min_length=1,max_length=50)
    origin: Origin = "user"
    explicit: bool = False


def entry_dict(row, anchors):
    return {**dict(row), **json.loads(row["data"]), "anchors":anchors.get(row["id"],[])}


def all_items(connection):
    references = {}
    for row in connection.execute("SELECT item,anchor FROM knowledge_sources ORDER BY rowid"):
        references.setdefault(row["item"],[]).append(row["anchor"])
    output = []
    for row in connection.execute("SELECT * FROM knowledge_items ORDER BY created,id"):
        entry = entry_dict(row,references)
        del entry["data"]
        output.append(entry)
    return output


@router.get("")
def snapshot():
    with db() as connection:
        connection.execute("BEGIN")
        return {
            "items":all_items(connection),
            "sources":[source_dict(row) for row in connection.execute(
                """SELECT source_anchors.* FROM source_anchors WHERE
                EXISTS (SELECT 1 FROM knowledge_sources WHERE anchor = source_anchors.id)""")],
            "links":[{**dict(row),"explicit":bool(row["explicit"])} for row in connection.execute("SELECT * FROM knowledge_links ORDER BY rowid")],
        }


@router.post("/anchors")
def define_anchor(body: Source):
    fields = body.model_dump()
    try:
        with db() as connection:
            key = put_anchor(connection,body.paper,fields)
            return source_dict(connection.execute("SELECT * FROM source_anchors WHERE id = ?", (key,)).fetchone())
    except ValueError as error:
        raise HTTPException(422,str(error)) from None


@router.put("/items/{entry_id}")
def save(entry_id: UUID, entry: Entry):
    if entry_id != entry.id or (entry.kind == "node" and not entry.paper):
        raise HTTPException(422,"Invalid entry identity or paper")
    key = str(entry_id)
    fields = entry.model_dump(mode="json", exclude={"id","kind","paper","anchors","sources"})
    try:
        with db() as connection:
            connection.execute("BEGIN IMMEDIATE")
            previous = connection.execute("SELECT * FROM knowledge_items WHERE id = ?",(key,)).fetchone()
            if previous and (entry.kind != previous["kind"] or entry.paper != previous["paper"]):
                raise HTTPException(409,"Entry type and paper cannot change")
            if entry.paper and not connection.execute("SELECT 1 FROM papers WHERE id = ?",(entry.paper,)).fetchone():
                raise HTTPException(404,"Paper not found")
            if previous:
                prior = json.loads(previous["data"])
                if prior["origin"] == "ai":
                    fields["origin"] = "ai"
                changed = any(fields[field] != prior.get(field) for field in ("title","text","category","answer"))
                fields["edited"] = fields["edited"] or prior["edited"] or (prior["origin"] == "ai" and changed)
            timestamp = now()
            connection.execute("""INSERT INTO knowledge_items VALUES (?,?,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated""",
                (key,entry.kind,entry.paper,json.dumps(fields),timestamp,timestamp))
            anchors = list(dict.fromkeys([*entry.anchors, *(put_anchor(connection,s.paper,s.model_dump()) for s in entry.sources)]))
            for anchor in anchors:
                source = connection.execute("SELECT paper FROM source_anchors WHERE id = ?",(anchor,)).fetchone()
                if not source or (entry.kind == "node" and source["paper"] != entry.paper):
                    raise HTTPException(422,"Unknown source or source from another paper")
            connection.execute("DELETE FROM knowledge_sources WHERE item = ?",(key,))
            connection.executemany("INSERT INTO knowledge_sources VALUES (?,?)", [(key,anchor) for anchor in anchors])
            return {"id":key, "kind":entry.kind, "paper":entry.paper, **fields,
                    "created":previous["created"] if previous else timestamp, "updated":timestamp, "anchors":anchors}
    except ValueError as error:
        raise HTTPException(422,str(error)) from None


@router.delete("/items/{entry_id}")
def remove(entry_id: UUID):
    with db() as connection:
        connection.execute("DELETE FROM knowledge_items WHERE id = ?",(str(entry_id),))
    return {"ok":True}


@router.put("/links")
def save_link(link: Link):
    start, end = str(link.from_id),str(link.to_id)
    with db() as connection:
        items = {row["id"]:row for row in connection.execute(
            "SELECT id,kind,paper FROM knowledge_items WHERE id IN (?,?)",(start,end))}
        if start == end or len(items) != 2:
            raise HTTPException(422,"Choose two existing distinct entries")
        left,right = items[start],items[end]
        pair = (left["kind"],right["kind"])
        allowed = (
            (pair == ("node","node") and left["paper"] == right["paper"] and link.relation in NODE_ROLES)
            or (pair == ("evidence","proposition") and link.relation in EVIDENCE_ROLES)
            or (pair == ("proposition","project") and link.relation == "belongs")
            or (pair == ("question","project") and link.relation == "belongs")
            or (pair == ("question","question") and link.relation == "related")
        )
        if not allowed:
            raise HTTPException(422,"Relationship does not apply to these entries")
        connection.execute("""INSERT INTO knowledge_links VALUES (?,?,?,?,?) ON CONFLICT(from_id,to_id)
            DO UPDATE SET relation=excluded.relation,origin=excluded.origin,explicit=excluded.explicit""",(start,end,link.relation,link.origin,link.explicit))
    return link.model_dump(mode="json")


@router.delete("/links/{start}/{end}")
def remove_link(start: UUID,end: UUID):
    with db() as connection:
        connection.execute("DELETE FROM knowledge_links WHERE from_id = ? AND to_id = ?",(str(start),str(end)))
    return {"ok":True}
