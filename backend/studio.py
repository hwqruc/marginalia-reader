"""Project memberships and immutable writing snapshots for the local editor."""

import json
import re
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field

from .knowledge import Input
from .store import db, now
from .sources import source_dict

router = APIRouter(prefix="/api/studio")


def migrate(connection):
    connection.execute("BEGIN IMMEDIATE")
    for statement in (
        """CREATE TABLE IF NOT EXISTS studio_profiles (
            project TEXT PRIMARY KEY REFERENCES knowledge_items(id) ON DELETE CASCADE,
            idea TEXT UNIQUE REFERENCES intelligence_records(id) ON DELETE SET NULL,
            context TEXT NOT NULL DEFAULT '', decisions TEXT NOT NULL DEFAULT '[]'
        )""",
        """CREATE TABLE IF NOT EXISTS studio_papers (
            project TEXT REFERENCES knowledge_items(id) ON DELETE CASCADE,
            paper TEXT REFERENCES papers(id) ON DELETE CASCADE, PRIMARY KEY(project,paper)
        )""",
        """CREATE TABLE IF NOT EXISTS studio_items (
            project TEXT REFERENCES knowledge_items(id) ON DELETE CASCADE,
            item TEXT REFERENCES knowledge_items(id) ON DELETE CASCADE, PRIMARY KEY(project,item)
        )""",
        """CREATE TABLE IF NOT EXISTS studio_documents (
            id TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES knowledge_items(id) ON DELETE CASCADE,
            title TEXT NOT NULL, kind TEXT NOT NULL, style TEXT NOT NULL, archived INTEGER NOT NULL,
            content TEXT NOT NULL, revision INTEGER NOT NULL, updated TEXT NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS studio_versions (
            id TEXT PRIMARY KEY, document TEXT NOT NULL REFERENCES studio_documents(id) ON DELETE CASCADE,
            label TEXT NOT NULL, snapshot TEXT NOT NULL, created TEXT NOT NULL
        )""",
        "CREATE INDEX IF NOT EXISTS studio_documents_project ON studio_documents(project,updated)",
        "CREATE INDEX IF NOT EXISTS studio_versions_document ON studio_versions(document,created)",
    ):
        connection.execute(statement)
    connection.execute("""CREATE VIRTUAL TABLE IF NOT EXISTS studio_source_fts
        USING fts5(quote, content='source_anchors', content_rowid='rowid')""")
    connection.execute("INSERT INTO studio_source_fts(studio_source_fts) VALUES ('rebuild')")
    connection.execute("""CREATE TRIGGER IF NOT EXISTS studio_source_add AFTER INSERT ON source_anchors BEGIN
        INSERT INTO studio_source_fts(rowid,quote) VALUES(new.rowid,new.quote);
        END""")
    connection.execute("""CREATE TRIGGER IF NOT EXISTS studio_source_remove AFTER DELETE ON source_anchors BEGIN
        INSERT INTO studio_source_fts(studio_source_fts,rowid,quote) VALUES('delete',old.rowid,old.quote);
        END""")
    from .usage import migrate as migrate_usage
    migrate_usage(connection)
    connection.execute("PRAGMA user_version = 5")


def project_row(connection, project):
    row = connection.execute("SELECT * FROM knowledge_items WHERE id=? AND kind='project'",(str(project),)).fetchone()
    if row is None:
        raise HTTPException(404,"Project not found")
    return row


def document_row(connection, project, document):
    row = connection.execute("SELECT * FROM studio_documents WHERE id=? AND project=?",
                             (str(document),str(project))).fetchone()
    if row is None:
        raise HTTPException(404,"Document not found")
    return row


def serialize_document(row):
    return {**dict(row),"content":json.loads(row["content"]),"archived":bool(row["archived"])}


class ProjectInput(Input):
    title: str = Field(min_length=1,max_length=500)
    idea: UUID | None = None


class Decision(Input):
    title: str = Field(min_length=1,max_length=300)
    reason: str = Field(default="",max_length=3000)


class Profile(Input):
    context: str = Field(default="",max_length=12000)
    decisions: list[Decision] = Field(default_factory=list,max_length=40)


class Document(Input):
    id: UUID
    title: str = Field(min_length=1,max_length=500)
    kind: str = Field(default="paper",max_length=30)
    style: str = Field(default="apa",max_length=70)
    archived: bool = False
    content: dict
    revision: int = Field(ge=0)


class Search(Input):
    text: str = Field(min_length=1,max_length=5000)
    global_scope: bool = False


@router.post("/projects/{project}/sources")
def search_sources(project: UUID, body: Search):
    words = list(dict.fromkeys(re.findall(r"[^\W_]{2,40}",body.text.casefold())))[:30]
    if not words:
        return []
    match = " OR ".join(f'"{word}"' for word in words)
    with db() as connection:
        project_row(connection,project)
        return [source_dict(row) for row in connection.execute("""
            SELECT a.* FROM studio_source_fts JOIN source_anchors a ON a.rowid=studio_source_fts.rowid
            WHERE studio_source_fts MATCH ? AND (? OR EXISTS (
                SELECT 1 FROM studio_papers WHERE project=? AND paper=a.paper
            ) OR EXISTS (
                SELECT 1 FROM knowledge_sources k JOIN studio_items i ON i.item=k.item
                WHERE i.project=? AND k.anchor=a.id
            )) AND (EXISTS (SELECT 1 FROM annotation_sources WHERE anchor=a.id)
                       OR EXISTS (SELECT 1 FROM knowledge_sources WHERE anchor=a.id))
            ORDER BY rank LIMIT 20""",(match,body.global_scope,str(project),str(project)))]


class Version(Input):
    label: str = Field(min_length=1,max_length=180)


@router.post("/projects")
def create_project(body: ProjectInput):
    with db() as connection:
        connection.execute("BEGIN IMMEDIATE")
        idea = None
        if body.idea:
            found = connection.execute("SELECT project FROM studio_profiles WHERE idea=?",(str(body.idea),)).fetchone()
            if found:
                return {"id":found["project"]}
            idea = connection.execute("SELECT * FROM intelligence_records WHERE id=? AND kind='idea'",(str(body.idea),)).fetchone()
            if not idea:
                raise HTTPException(404,"Idea not found")
        project = str(uuid4())
        stamp = now()
        context = json.loads(idea["data"]) if idea else {}
        connection.execute("INSERT INTO knowledge_items VALUES (?, 'project', NULL, ?, ?, ?)",
                           (project,json.dumps({"title":body.title,"text":context.get("text","")}),stamp,stamp))
        connection.execute("INSERT INTO studio_profiles(project,idea,context) VALUES (?,?,?)",
                           (project,str(body.idea) if idea else None,context.get("text","")[:12000]))
        if idea:
            if idea["paper"]:
                connection.execute("INSERT INTO studio_papers VALUES (?,?)",(project,idea["paper"]))
            for item in context.get("related",[]):
                connection.execute("""INSERT OR IGNORE INTO studio_items SELECT ?,id FROM knowledge_items
                                      WHERE id=? AND kind IN ('question','evidence','node','proposition')""",(project,item))
                connection.execute("""INSERT OR IGNORE INTO studio_papers SELECT ?,a.paper FROM knowledge_sources s
                                      JOIN source_anchors a ON s.anchor=a.id WHERE s.item=?""",(project,item))
    return {"id":project}


@router.get("/projects/{project}")
def get_project(project: UUID):
    key=str(project)
    with db() as connection:
        connection.execute("BEGIN")
        project_row(connection,project)
        profile=connection.execute("SELECT * FROM studio_profiles WHERE project=?",(key,)).fetchone()
        return {"idea":profile["idea"] if profile else None,"context":profile["context"] if profile else "",
                "decisions":json.loads(profile["decisions"]) if profile else [],
                "papers":[row[0] for row in connection.execute("SELECT paper FROM studio_papers WHERE project=?",(key,))],
                "items":[row[0] for row in connection.execute("SELECT item FROM studio_items WHERE project=?",(key,))],
                "documents":[dict(row) for row in connection.execute("""SELECT id,title,kind,style,archived,revision,updated
                    FROM studio_documents WHERE project=? ORDER BY updated DESC""",(key,))]}


@router.put("/projects/{project}/profile")
def update_profile(project: UUID, body: Profile):
    with db() as connection:
        project_row(connection,project)
        connection.execute("""INSERT INTO studio_profiles(project,context,decisions) VALUES (?,?,?)
            ON CONFLICT(project) DO UPDATE SET context=excluded.context,decisions=excluded.decisions""",
                           (str(project),body.context,json.dumps(body.model_dump()["decisions"])))
    return body


@router.put("/projects/{project}/members/{kind}/{target}")
@router.delete("/projects/{project}/members/{kind}/{target}")
def membership(project: UUID, kind: Literal["paper","item"], target: str, request: Request):
    target_table, member_table = ("papers","studio_papers") if kind=="paper" else ("knowledge_items","studio_items")
    if len(target)>64:
        raise HTTPException(422,"Invalid member ID")
    with db() as connection:
        project_row(connection,project)
        if request.method=="DELETE":
            connection.execute(f"DELETE FROM {member_table} WHERE project=? AND {kind}=?",(str(project),target))
        else:
            type_filter="" if kind=="paper" else " AND kind IN ('node','question','proposition','evidence')"
            if not connection.execute(f"SELECT 1 FROM {target_table} WHERE id=?{type_filter}",(target,)).fetchone():
                raise HTTPException(404,"Library member not found")
            connection.execute(f"INSERT OR IGNORE INTO {member_table} VALUES (?,?)",(str(project),target))
    return {"saved":True}


NODE_TYPES=set("doc paragraph text heading bulletList orderedList listItem blockquote codeBlock hardBreak horizontalRule table tableRow tableCell tableHeader citation formula placeholder figure".split())
MARK_TYPES={"bold","italic","underline","strike","code","link"}


def validate_document(content):
    if content.get("type")!="doc":
        raise HTTPException(422,"Expected a structured manuscript")
    def check(node,depth):
        if not isinstance(node,dict) or depth>30 or node.get("type") not in NODE_TYPES:
            raise HTTPException(422,"Invalid manuscript block")
        if not isinstance(node.get("attrs",{}),dict) or not isinstance(node.get("content",[]),list):
            raise HTTPException(422,"Invalid manuscript attributes")
        if not isinstance(node.get("text",""),str) or not isinstance(node.get("marks",[]),list):
            raise HTTPException(422,"Invalid manuscript text")
        attrs=node.get("attrs",{})
        if node["type"]=="figure":
            if not isinstance(attrs.get("src"),str) or not re.fullmatch(
                r"data:image/(png|jpeg);base64,[A-Za-z0-9+/=]{1,123000}",attrs["src"]
            ) or not all(isinstance(attrs.get(key),int) and 1<=attrs[key]<=500 for key in ("width","height")):
                raise HTTPException(422,"Invalid inline image")
        if node["type"]=="citation":
            papers=attrs.get("papers")
            if not isinstance(papers,list) or not 1<=len(papers)<=40 or any(
                not isinstance(paper,str) or not re.fullmatch(r"[a-f0-9]{64}",paper) for paper in papers
            ) or not isinstance(attrs.get("id"),str):
                raise HTTPException(422,"Invalid citation identity")
        for mark in node.get("marks",[]):
            if not isinstance(mark,dict) or mark.get("type") not in MARK_TYPES:
                raise HTTPException(422,"Invalid manuscript mark")
        for child in node.get("content",[]):
            check(child,depth+1)
    check(content,0)


@router.get("/projects/{project}/documents/{document}")
def get_document(project: UUID, document: UUID):
    with db() as connection:
        return serialize_document(document_row(connection,project,document))


@router.put("/projects/{project}/documents/{document}")
def save_document(project: UUID, document: UUID, body: Document):
    if document != body.id:
        raise HTTPException(422,"Invalid document ID")
    validate_document(body.content)
    fields=(body.title,body.kind,body.style,int(body.archived),json.dumps(body.content,ensure_ascii=False))
    with db() as connection:
        connection.execute("BEGIN IMMEDIATE")
        project_row(connection,project)
        prior=connection.execute("SELECT project,revision FROM studio_documents WHERE id=?",(str(document),)).fetchone()
        if prior and (prior["project"]!=str(project) or prior["revision"]!=body.revision):
            raise HTTPException(409,"This document changed. Reopen it before saving.")
        connection.execute("""INSERT INTO studio_documents VALUES (?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET title=excluded.title,kind=excluded.kind,style=excluded.style,
            archived=excluded.archived,content=excluded.content,revision=excluded.revision,updated=excluded.updated""",
                           (str(document),str(project),*fields,body.revision+1,now()))
        return serialize_document(document_row(connection,project,document))


def snapshot(connection,row,label):
    key=str(uuid4())
    connection.execute("INSERT INTO studio_versions VALUES (?,?,?,?,?)",
                       (key,row["id"],label,json.dumps(serialize_document(row),ensure_ascii=False),now()))
    return {"id":key}


@router.get("/projects/{project}/documents/{document}/versions")
def versions(project: UUID, document: UUID):
    with db() as connection:
        document_row(connection,project,document)
        return [dict(row) for row in connection.execute(
            "SELECT id,label,created FROM studio_versions WHERE document=? ORDER BY created DESC",(str(document),))]


@router.post("/projects/{project}/documents/{document}/versions")
def save_version(project: UUID, document: UUID, body: Version):
    with db() as connection:
        connection.execute("BEGIN IMMEDIATE")
        return snapshot(connection,document_row(connection,project,document),body.label)


@router.get("/projects/{project}/documents/{document}/versions/{version}")
def read_version(project: UUID, document: UUID, version: UUID):
    with db() as connection:
        document_row(connection,project,document)
        row=connection.execute("SELECT snapshot FROM studio_versions WHERE id=? AND document=?",(str(version),str(document))).fetchone()
        if not row:
            raise HTTPException(404,"Version not found")
        return json.loads(row[0])


@router.post("/projects/{project}/documents/{document}/versions/{version}")
def restore_version(project: UUID, document: UUID, version: UUID):
    with db() as connection:
        connection.execute("BEGIN IMMEDIATE")
        current=document_row(connection,project,document)
        historical=read_version(project,document,version)
        snapshot(connection,current,"Before restoring")
        connection.execute("""UPDATE studio_documents SET title=?,kind=?,style=?,archived=?,content=?,
                              revision=revision+1,updated=? WHERE id=?""",
                           (historical["title"],historical["kind"],historical["style"],int(historical["archived"]),
                            json.dumps(historical["content"],ensure_ascii=False),now(),str(document)))
        return serialize_document(document_row(connection,project,document))


class Review(Input):
    text: str = Field(min_length=1,max_length=5000)
    mode: Literal["argument","polish","translate","methods","consistency","peer-review"] = "argument"
    instructions: str = Field(default="",max_length=700)
    context: bool = False


def review_result(output):
    response=json.loads(output.strip().removeprefix("```json").removesuffix("```").strip())
    if not isinstance(response,dict):
        raise ValueError("Invalid review")
    replacement,reason=response.get("replacement"),response.get("reason")
    if not isinstance(replacement,str) or not isinstance(reason,str) or len(replacement)>7500 or not 0<len(reason)<=3500:
        raise ValueError("Invalid review")
    return {"replacement":replacement,"reason":reason}
