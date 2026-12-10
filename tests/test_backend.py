import hashlib
import json
import sqlite3
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import store
from backend.backup import backup, restore
from backend.main import app

ROOT = Path(__file__).resolve().parents[1]
LOCAL = {"X-Marginalia": "local"}


@pytest.fixture
def client(tmp_path, monkeypatch):
    path = tmp_path / "live"
    monkeypatch.setattr(store, "DATA", path)
    monkeypatch.setattr(store, "PDF_DIR", path / "pdf")
    monkeypatch.setattr("backend.main.PDF_DIR", path / "pdf")
    monkeypatch.setenv("MARGINALIA_SKIP_SAMPLE", "1")
    with TestClient(app, base_url="http://localhost:8765") as session:
        yield session


def import_pdf(client):
    content = (ROOT / "assets/reading-as-a-method.pdf").read_bytes()
    headers = {**LOCAL, "Content-Type":"application/pdf",
               "X-Paper-Metadata":json.dumps({"title":"Fixture","pages":4})}
    response = client.post("/api/papers", headers=headers, content=content)
    assert response.status_code == 200
    return response.json()["id"], content


def test_import_original_bytes_and_deduplicate(client):
    paper, content = import_pdf(client)
    assert import_pdf(client)[0] == paper == hashlib.sha256(content).hexdigest()
    assert len(client.get("/api/papers").json()) == 1
    assert client.get(f"/api/papers/{paper}/pdf").content == content
    assert client.get(f"/api/papers/{paper}/pdf", headers={"Range":"bytes=0-3"}).content == b"%PDF"
    assert client.get("/api/papers/invalid/pdf").status_code == 404


def test_save_reading_progress_and_note(client):
    paper, _ = import_pdf(client)
    note = str(uuid4())
    base = f"/api/papers/{paper}"
    features = {"id":note,"page":2,"quote":"argument","rects":[{"x":.2,"y":.3,"w":.2,"h":.02}],
                "color":"green","mark":"underline","text":"My note","source":"user"}
    assert client.put(f"{base}/notes/{note}", headers=LOCAL, json=features).status_code == 200
    assert client.get(base + "/notes").json()[0]["text"] == "My note"
    assert client.patch(base, headers=LOCAL, json={"page":3,"folder":"Project/Methods"}).json()["page"] == 3
    assert client.delete(f"{base}/notes/{note}", headers=LOCAL).status_code == 200
    assert client.get(base + "/notes").json() == []


def test_local_boundary_and_invalid_upload(client):
    assert client.get("/api/papers", headers={"Origin":"https://other.invalid"}).status_code == 403
    assert client.get("/api/papers", headers={"Host":"other.invalid"}).status_code == 400
    assert client.put("/api/settings", json={}).status_code == 403
    headers = {**LOCAL,"Content-Type":"application/pdf","X-Paper-Metadata":"{}"}
    assert client.post("/api/papers",headers=headers,content=b"invalid").status_code == 415


def config(client, **kwargs):
    defaults = {key:value for key,value in client.get("/api/settings").json().items() if key not in {"hasKey", "canRemember", "keySaved"}}
    return client.put("/api/settings", headers=LOCAL, json={
        **defaults,"provider":"custom","base":"https://fixture.invalid/v1","model":"fixture",**kwargs})


def test_stream_cache_and_credential_exclusion(client):
    assert config(client, key="marginalia-fake-test-key").json()["hasKey"]
    calls = []
    real = httpx.AsyncClient
    def provider(request):
        calls.append(request)
        assert request.headers["Authorization"] == "Bearer marginalia-fake-test-key"
        chunks = [b'data: {"choices":[{"delta":{"content":"Translated "}}]}\n\n',
                  b'data: {"choices":[{"delta":{"content":"passage"}}]}\n\ndata: [DONE]\n\n']
        return httpx.Response(200, content=b"".join(chunks))
    with patch("backend.model.httpx.AsyncClient", side_effect=lambda **kwargs:
               real(transport=httpx.MockTransport(provider), **kwargs)):
        body = {"text":"Example passage", "context":"A nearby sentence", "title":"Example"}
        first = client.post("/api/translate", headers=LOCAL, json=body)
        again = client.post("/api/translate", headers=LOCAL, json=body)
    assert len(calls) == 1
    first_events = [json.loads(line) for line in first.text.splitlines()]
    assert "".join(item.get("text","") for item in first_events) == "Translated passage"
    assert first_events[-1]["done"]
    assert json.loads(again.text.splitlines()[0])["cached"]
    assert "marginalia-fake-test-key" not in client.get("/api/settings").text
    assert b"marginalia-fake-test-key" not in (store.DATA / "library.sqlite3").read_bytes()
    assert config(client, base="http://fixture.invalid/v1").status_code == 400


def test_backup_and_restore_with_no_cache_or_overwrite(client, tmp_path):
    paper, content = import_pdf(client)
    with store.db() as connection:
        connection.execute("INSERT INTO cache VALUES ('fixture','Private model result','2026')")
    archive = tmp_path / "backup.zip"
    destination = tmp_path / "restored"
    backup(store.DATA, archive)
    restore(archive, destination)
    assert (destination / "pdf" / f"{paper}.pdf").read_bytes() == content
    with sqlite3.connect(destination / "library.sqlite3") as connection:
        assert connection.execute("SELECT title FROM papers").fetchone() == ("Fixture",)
        assert connection.execute("SELECT COUNT(*) FROM cache").fetchone() == (0,)
    with pytest.raises(FileExistsError):
        restore(archive, destination)


def test_create_empty_folder_and_save_pdf_to_it(client):
    assert client.post("/api/folders", headers=LOCAL, json={"path":" Reading / Methods "}).json() == [
        "Reading", "Reading/Methods"]
    content = (ROOT / "assets/reading-as-a-method.pdf").read_bytes()
    headers = {**LOCAL, "Content-Type":"application/pdf", "X-Paper-Metadata":json.dumps(
        {"title":"Fixture","pages":4,"folder":"Reading/Methods"})}
    response = client.post("/api/papers", headers=headers, content=content)
    assert response.json()["folder"] == "Reading/Methods"
    assert not response.json()["alreadySaved"]
    assert client.post("/api/papers", headers=headers, content=content).json()["alreadySaved"]
    assert client.get("/api/folders").json() == ["Reading", "Reading/Methods"]


def test_provider_key_only_resolves_preset_and_keeps_key_out_of_response(client, monkeypatch):
    vault = {}
    monkeypatch.setattr("backend.credentials.available", lambda: True)
    monkeypatch.setattr("backend.credentials.read", lambda base: vault.get(base, ""))
    monkeypatch.setattr("backend.credentials.write", lambda base, key: vault.update({base:key}))
    response = config(client, provider="deepseek", model="", base="", key="fixture-key", remember=True)
    assert response.status_code == 200
    assert response.json()["model"] == "deepseek-flash"
    assert response.json()["keySaved"]
    assert "fixture-key" not in response.text
    assert client.get("/api/settings").json()["keySaved"]
