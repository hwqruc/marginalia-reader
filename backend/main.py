import hashlib
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .model import MODES, completion, endpoint
from .store import ID_PATTERN, PDF_DIR, ROOT, add_paper, db, init, now, paper_dict, preferences

MAX_PDF = 180 * 1024 * 1024
ORIGINS = {"http://127.0.0.1:8765", "http://localhost:8765", "http://127.0.0.1:5173", "http://localhost:5173"}


@asynccontextmanager
async def lifespan(application):
    init()
    application.state.key = os.environ.get("MARGINALIA_API_KEY", "")
    yield
    application.state.key = ""


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


@app.middleware("http")
async def browser_boundary(request, call_next):
    if request.url.path.startswith("/api/"):
        origin = request.headers.get("origin")
        if (origin and origin not in ORIGINS) or request.headers.get("sec-fetch-site") == "cross-site":
            return JSONResponse({"detail": "Untrusted origin"}, 403)
        if request.method not in {"GET", "HEAD"} and request.headers.get("x-marginalia") != "local":
            return JSONResponse({"detail": "Local client header required"}, 403)
        if request.method in {"POST", "PATCH", "PUT"} and request.url.path != "/api/papers":
            length = request.headers.get("content-length", "")
            if not length.isdecimal() or int(length) > 512_000:
                return JSONResponse({"detail": "JSON body too large or length missing"}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; "
        "worker-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' blob:; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(_request, _error):
    return JSONResponse({"detail": "Invalid request fields"}, 422)


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Settings(StrictModel):
    language: Literal["en", "zh"]
    target: str = Field(min_length=1, max_length=100)
    theme: Literal["light", "warm", "dark"]
    auto: bool
    style: Literal["academic", "literal", "plain"]
    base: str = Field(max_length=1000)
    model: str = Field(max_length=200)
    temperature: float = Field(ge=0, le=2)
    tokens: int = Field(ge=32, le=16000)
    timeout: int = Field(ge=3, le=120)
    prompt: str = Field(max_length=3000)
    key: str | None = Field(default=None, max_length=3000, repr=False)


class Metadata(StrictModel):
    title: str = Field(default="", max_length=500)
    author: str = Field(default="", max_length=500)
    year: str = Field(default="", max_length=12)
    doi: str = Field(default="", max_length=250)
    folder: str = Field(default="", max_length=300)
    tags: list[str] = Field(default_factory=list, max_length=40)
    pages: int = Field(default=1, ge=1, le=25000)
    filename: str = Field(default="document.pdf", max_length=300)


class PaperPatch(StrictModel):
    title: str = Field(default="", max_length=500)
    author: str = Field(default="", max_length=500)
    year: str = Field(default="", max_length=12)
    doi: str = Field(default="", max_length=250)
    folder: str = Field(default="", max_length=300)
    tags: list[str] = Field(default_factory=list, max_length=40)
    favorite: bool = False
    page: int = Field(default=1, ge=1)
    status: Literal["unread", "reading", "finished"] = "unread"


class Anchor(StrictModel):
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    w: float = Field(gt=0, le=1)
    h: float = Field(gt=0, le=1)


class Annotation(StrictModel):
    id: UUID
    page: int = Field(ge=0)
    quote: str = Field(max_length=18000)
    rects: list[Anchor] = Field(max_length=500)
    color: Literal["yellow", "green", "blue", "red", "purple"]
    mark: Literal["highlight", "underline"]
    text: str = Field(max_length=30000)
    source: Literal["user", "ai"]
    collapsed: bool = False
    updated: str = ""
    created: str = ""


class Selection(StrictModel):
    text: str = Field(min_length=1, max_length=12000)
    title: str = Field(default="", max_length=500)
    context: str = Field(default="", max_length=1600)
    mode: str = Field(default="", max_length=30)
    refresh: bool = False


def get_paper(connection, paper_id):
    if not ID_PATTERN.fullmatch(paper_id):
        raise HTTPException(404, "Paper not found")
    row = connection.execute("SELECT * FROM papers WHERE id = ?", (paper_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Paper not found")
    return paper_dict(row)


@app.get("/api/papers")
def papers():
    with db() as connection:
        return [paper_dict(row) for row in connection.execute("SELECT * FROM papers ORDER BY opened DESC, added DESC")]


@app.post("/api/papers")
async def upload(request: Request):
    if request.headers.get("content-type") != "application/pdf":
        raise HTTPException(415, "Expected PDF bytes")
    try:
        values = json.loads(request.headers["x-paper-metadata"])
        fields = Metadata.model_validate(values).model_dump()
    except (KeyError, ValueError):
        raise HTTPException(422, "Invalid PDF metadata") from None
    digest = hashlib.sha256()
    total = 0
    prefix = bytearray()
    temporary = None
    try:
        with NamedTemporaryFile(dir=PDF_DIR, delete=False) as handle:
            temporary = Path(handle.name)
            async for chunk in request.stream():
                total += len(chunk)
                if total > MAX_PDF:
                    raise HTTPException(413, "PDF exceeds 180 MiB")
                if len(prefix) < 1024:
                    prefix.extend(chunk[:1024 - len(prefix)])
                digest.update(chunk)
                handle.write(chunk)
        if b"%PDF-" not in prefix:
            raise HTTPException(415, "Unrecognized PDF")
        paper_id = digest.hexdigest()
        target = PDF_DIR / f"{paper_id}.pdf"
        os.replace(temporary, target)
        with db() as connection:
            add_paper(connection, {**fields, "id": paper_id, "title": fields["title"] or fields["filename"]})
            return get_paper(connection, paper_id)
    finally:
        if temporary:
            temporary.unlink(missing_ok=True)


@app.get("/api/papers/{paper_id}/pdf")
def pdf(paper_id: str):
    with db() as connection:
        get_paper(connection, paper_id)
    return FileResponse(PDF_DIR / f"{paper_id}.pdf", media_type="application/pdf")


@app.patch("/api/papers/{paper_id}")
def patch_paper(paper_id: str, body: PaperPatch):
    fields = body.model_dump(exclude_unset=True)
    with db() as connection:
        paper = get_paper(connection, paper_id)
        if "page" in fields:
            fields["page"] = min(fields["page"], paper["pages"])
            fields["opened"] = now()
        if "tags" in fields:
            fields["tags"] = json.dumps(fields["tags"])
        if fields:
            assignment = ", ".join(f"{key} = ?" for key in fields)
            connection.execute(f"UPDATE papers SET {assignment} WHERE id = ?", (*fields.values(), paper_id))
        return get_paper(connection, paper_id)


@app.get("/api/papers/{paper_id}/notes")
def annotations(paper_id: str):
    with db() as connection:
        get_paper(connection, paper_id)
        return [json.loads(row[0]) for row in connection.execute(
            "SELECT data FROM annotations WHERE paper = ? ORDER BY rowid", (paper_id,))]


@app.put("/api/papers/{paper_id}/notes/{note_id}")
def save_note(paper_id: str, note_id: UUID, body: Annotation):
    with db() as connection:
        paper = get_paper(connection, paper_id)
        if note_id != body.id or body.page > paper["pages"]:
            raise HTTPException(400, "Invalid note anchor")
        data = body.model_dump(mode="json")
        data["updated"] = now()
        existing = connection.execute("SELECT paper, data FROM annotations WHERE id = ?", (str(note_id),)).fetchone()
        if existing and existing["paper"] != paper_id:
            raise HTTPException(409, "Duplicate annotation")
        data["created"] = json.loads(existing["data"])["created"] if existing else now()
        connection.execute("""INSERT INTO annotations VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data""", (str(note_id), paper_id, json.dumps(data)))
        return data


@app.delete("/api/papers/{paper_id}/notes/{note_id}")
def delete_note(paper_id: str, note_id: UUID):
    with db() as connection:
        get_paper(connection, paper_id)
        connection.execute("DELETE FROM annotations WHERE id = ? AND paper = ?", (str(note_id), paper_id))
    return {"ok": True}


@app.get("/api/settings")
def get_settings(request: Request):
    with db() as connection:
        return {**preferences(connection), "hasKey": bool(request.app.state.key)}


@app.put("/api/settings")
def set_settings(request: Request, body: Settings):
    if body.base:
        endpoint(body.base)
    with db() as connection:
        previous = preferences(connection)
        settings = body.model_dump(exclude={"key"})
        connection.execute("INSERT OR REPLACE INTO preferences VALUES (1, ?)", (json.dumps(settings),))
    if body.key is not None:
        request.app.state.key = body.key
    elif previous["base"] != body.base:
        request.app.state.key = ""
    return {**settings, "hasKey": bool(request.app.state.key)}


def stream(request, body, probe=False):
    with db() as connection:
        settings = preferences(connection)
    if not (settings["base"] and settings["model"]):
        raise HTTPException(409, "Configure a model to translate")
    if body.mode and body.mode not in MODES:
        raise HTTPException(400, "Unknown reading action")
    return StreamingResponse(
        completion(settings, request.app.state.key, body.model_dump(), body.refresh, probe),
        media_type="application/x-ndjson",
    )


@app.post("/api/translate")
def translate(request: Request, body: Selection):
    return stream(request, body)


@app.post("/api/model/test")
def test_model(request: Request):
    return stream(request, Selection(text="A local model connection test."), probe=True)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/{path:path}")
def frontend(path: str):
    if path.startswith("api/"):
        raise HTTPException(404)
    root = (ROOT / "frontend" / "dist").resolve()
    candidate = (root / (path or "index.html")).resolve()
    if root in candidate.parents and candidate.is_file():
        return FileResponse(candidate)
    raise HTTPException(404, "Build the frontend or use the Vite development server.")
