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


def test_knowledge_migration_and_shared_anchor_round_trip(client,tmp_path):
    paper, _ = import_pdf(client)
    uid = str(uuid4())
    note = {"id":uid,"page":1,"quote":"Exact source","rects":[{"x":.1,"y":.2,"w":.14,"h":.03}],
            "color":"purple","mark":"highlight","text":"Original private note","source":"user"}
    assert client.put(f"/api/papers/{paper}/notes/{uid}",headers=LOCAL,json=note).status_code == 200
    with store.db() as connection:
        saved = connection.execute("SELECT data FROM annotations WHERE id=?",(uid,)).fetchone()[0]
        for table in ("knowledge_links","knowledge_sources","knowledge_items","annotation_sources","source_anchors"):
            connection.execute("DROP TABLE "+table)
        connection.execute("PRAGMA user_version=2")
    store.init()
    with store.db() as connection:
        assert connection.execute("PRAGMA user_version").fetchone()[0] == 5
        assert connection.execute("SELECT data FROM annotations WHERE id=?",(uid,)).fetchone()[0] == saved
    note_anchor = client.get(f"/api/papers/{paper}/notes").json()[0]["anchor_id"]
    def item(kind, **fields):
        key = str(uuid4())
        response = client.put(f"/api/knowledge/items/{key}",headers=LOCAL,json={"id":key,"kind":kind,**fields})
        assert response.status_code == 200, response.text
        return response.json()
    question = item("question",sources=[{"paper":paper,"page":1,"quote":note["quote"],"rects":note["rects"]}])
    evidence = item("evidence",anchors=question["anchors"])
    assert evidence["anchors"] == question["anchors"] == [note_anchor]
    first,second = item("proposition"),item("proposition")
    for target,role in ((first,"supports"),(second,"challenges")):
        response = client.put("/api/knowledge/links",headers=LOCAL,json={
            "from_id":evidence["id"],"to_id":target["id"],"relation":role})
        assert response.status_code == 200
    assert client.delete("/api/knowledge/items/"+question["id"],headers=LOCAL).status_code == 200
    snapshot = client.get("/api/knowledge").json()
    assert len(snapshot["sources"]) == 1
    assert {entry["relation"] for entry in snapshot["links"]} == {"supports","challenges"}
    assert client.get(f"/api/papers/{paper}/notes").json()[0]["anchor_id"] == note_anchor
    original = (ROOT / "assets/reading-as-a-method.pdf").read_bytes()
    second_paper = client.post("/api/papers", headers={**LOCAL,"Content-Type":"application/pdf",
        "X-Paper-Metadata":json.dumps({"title":"Second fixture","pages":4})},
        content=original+b"\n% second fixture\n").json()["id"]
    fields = {key:value for key,value in evidence.items() if key not in {"created","updated"}}
    updated = client.put("/api/knowledge/items/"+evidence["id"],headers=LOCAL,json={
        **fields,"sources":[{"paper":second_paper,"page":1,"quote":"Second source","rects":[]}]})
    assert updated.status_code == 200
    updated_snapshot=client.get("/api/knowledge").json()
    assert {source["paper"] for source in updated_snapshot["sources"]} == {paper,second_paper}
    archive,destination=tmp_path/"knowledge.zip",tmp_path/"restored"
    backup(store.DATA,archive)
    restore(archive,destination)
    with sqlite3.connect(destination/"library.sqlite3") as restored:
        assert restored.execute("SELECT COUNT(*) FROM knowledge_links").fetchone() == (2,)
        assert restored.execute("SELECT COUNT(*) FROM knowledge_sources").fetchone() == (2,)


def test_structured_ai_verifies_quote_and_filters_unknown_evidence():
    from backend.research_ai import AnalysisRequest, validate_result
    packet = AnalysisRequest(task="map",materials=[{"id":"test","page":7,"text":"This citation is verifiable."}])
    result = validate_result(packet,json.dumps({"nodes":[
        {"id":"a","title":"Claim","text":"Text","category":"finding","material":"test","quote":"This citation is verifiable."},
        {"id":"b","title":"Fabricated","text":"Text","category":"method","material":"test","quote":"Fabricated quotation"},
    ],"links":[{"start":"a","end":"b","relation":"supports"}]}))
    assert [(node["page"],node["verified"]) for node in result["nodes"]] == [(7,True),(None,False)]
    packet = AnalysisRequest(task="evidence",materials=[{"id":"known","text":"Evidence"}])
    result = validate_result(packet,json.dumps({"findings":[
        {"text":"Anchored","references":["known","unknown"]},{"text":"Ungrounded","references":["missing"]}]}))
    assert result == {"findings":[{"text":"Anchored","references":["known"]}]}


def test_intelligence_inbox_reference_transaction_and_guarded_undo(client):
    paper,_=import_pdf(client)
    draft={"destination":"evidence","paper":paper,"title":"Exact evidence","text":"The excerpt supports a separate claim.",
           "sources":[{"paper":paper,"page":1,"quote":"Read for the work a passage performs.","rects":[]}]}
    queue="/api/intelligence/queue"
    assert client.post(queue,headers=LOCAL,json={"items":[draft]}).json()["queued"]==1
    assert client.post(queue,headers=LOCAL,json={"items":[draft]}).json()["queued"]==0
    assert client.get("/api/knowledge").json()["items"]==[]
    row=client.get("/api/intelligence").json()["inbox"][0]
    proposition=str(uuid4())
    assert client.put("/api/knowledge/items/"+proposition,headers=LOCAL,json={
        "id":proposition,"kind":"proposition","title":"Claim"}).status_code==200
    url="/api/intelligence/inbox/"+row["id"]
    accepted=client.put(url,headers=LOCAL,json={"action":"accept","proposition":proposition,"role":"qualifies"}).json()
    links=client.get("/api/knowledge").json()["links"]
    assert links[0]["from_id"]==accepted["applied"] and links[0]["relation"]=="qualifies"
    assert client.put(url,headers=LOCAL,json={"action":"undo"}).json()["state"]=="pending"
    snapshot=client.get("/api/knowledge").json()
    assert len(snapshot["items"])==1 and snapshot["links"]==[]
    assert client.get("/api/intelligence/sources").json()[0]["paper"]==paper


def test_official_identity_and_plan_scope_are_separate(client,monkeypatch):
    from backend import chatgpt
    import hashlib
    import base64
    from urllib.parse import urlparse,parse_qs
    jwt=pytest.importorskip("jwt")
    from cryptography.hazmat.primitives.asymmetric import rsa
    from jwt.algorithms import RSAAlgorithm
    profile={}
    opened=[]
    monkeypatch.setattr(chatgpt,"available",lambda:True)
    monkeypatch.setattr(chatgpt,"stored",lambda:dict(profile))
    monkeypatch.setattr(chatgpt,"persist",lambda data:(profile.clear(),profile.update(data)))
    monkeypatch.setattr(chatgpt.subprocess,"run",lambda command,**_:opened.append(command[-1]))
    private=rsa.generate_private_key(public_exponent=65537,key_size=2048)
    jwk=json.loads(RSAAlgorithm.to_jwk(private.public_key()))
    jwk.update(kid="official-fixture",alg="RS256")
    class Response:
        def __init__(self,data):
            self.data=data
        def json(self):
            return self.data
    def provider(method,url,**kwargs):
        if url==chatgpt.DISCOVERY:
            return Response({"issuer":chatgpt.ISSUER,"jwks_uri":chatgpt.ISSUER+"/jwks"})
        if url.endswith("/jwks"):
            return Response({"keys":[jwk]})
        if url==chatgpt.RESOURCE+"/models":
            assert kwargs["headers"]=={"Authorization":"Bearer fixture"}
            return Response({"models":[
                {"slug":"fixture-model","visibility":"list","display_name":"Fixture Model"},
                {"slug":"hidden-model","visibility":"hidden"},
            ]})
        if url==chatgpt.TOKEN:
            query=parse_qs(urlparse(opened[-1]).query)
            verifier=kwargs["data"]["code_verifier"]
            assert query["code_challenge"][0]==base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
            assert kwargs["data"]["redirect_uri"]==query["redirect_uri"][0]
            raw=jwt.encode({"iss":chatgpt.ISSUER,"sub":"fixture","aud":"oaiapp_fixture","nonce":query["nonce"][0],
                             "email":"fixture@example.test","exp":int(__import__('time').time())+60},
                           private,algorithm="RS256",headers={"kid":"official-fixture"})
            return Response({"token_type":"Bearer","access_token":"fixture","expires_in":240,"id_token":raw,"scope":"openid email"})
        raise AssertionError(url)
    monkeypatch.setattr(chatgpt,"fetch",provider)
    client.base_url=httpx.URL("http://127.0.0.1:8765")
    assert client.post("/api/chatgpt/start",headers=LOCAL,json={}).json()["pending"]
    query=parse_qs(urlparse(opened[-1]).query)
    assert query["client_id"]==["dynamic_agent_client"]
    assert client.get("/auth/callback",params={"state":"invalid","code":"fixture","client_id":"oaiapp_fixture"}).status_code==400
    assert client.get("/auth/callback",params={"state":query["state"][0],"code":"fixture","client_id":"oaiapp_fixture"}).status_code==200
    assert client.get("/api/chatgpt").json()["connected"]
    assert not client.get("/api/chatgpt").json()["sharing"]
    assert client.get("/api/chatgpt/models").status_code==409
    profile["scopes"].append(chatgpt.ALLOWANCE)
    assert client.get("/api/chatgpt").json()["sharing"]
    assert client.get("/api/chatgpt/models").json()==[{"id":"fixture-model","name":"Fixture Model"}]


def test_chatgpt_plan_uses_system_proxy_and_responses_input(client, monkeypatch):
    from backend import chatgpt
    proxy="http://127.0.0.1:8888"
    monkeypatch.setattr(chatgpt,"getproxies",lambda:{"https":proxy})
    monkeypatch.setattr(chatgpt,"proxy_bypass",lambda host:False)
    assert chatgpt.connection_options(chatgpt.DISCOVERY)=={"proxy":proxy}
    assert chatgpt.connection_options("https://custom.example/v1")=={}
    monkeypatch.setattr(chatgpt,"access_token",lambda:"fixture-plan")
    config(client,ai_route="chatgpt",plan_model="fixture")
    real=httpx.AsyncClient

    def provider(request):
        assert str(request.url)=="https://api.openai.com/v1/responses"
        assert request.headers["Authorization"]=="Bearer fixture-plan"
        payload=json.loads(request.content)
        assert payload["input"][0]["role"]=="developer"
        assert payload["store"] is False and payload["stream"] is True
        return httpx.Response(200,content=(
            b'data: {"type":"response.output_text.delta","delta":"Translated passage"}\n\n'
            b'data: {"type":"response.completed","response":{}}\n\n'
        ))

    def open_client(**kwargs):
        assert kwargs.pop("proxy")==proxy
        return real(transport=httpx.MockTransport(provider),**kwargs)

    with patch("backend.model.httpx.AsyncClient",side_effect=open_client):
        response=client.post("/api/translate",headers=LOCAL,json={"text":"Example","title":"Fixture","context":""})
    assert json.loads(response.text.splitlines()[-1])["done"]


def test_writing_projects_preserve_shared_papers_versions_and_usage(client):
    paper,_=import_pdf(client)
    idea=str(uuid4())
    saved=client.put(f"/api/intelligence/records/{idea}",headers=LOCAL,
                     json={"id":idea,"kind":"idea","paper":paper,"title":"Idea","text":"Original context"})
    assert saved.status_code==200
    first=client.post("/api/studio/projects",headers=LOCAL,json={"title":"First","idea":idea}).json()["id"]
    other=client.post("/api/studio/projects",headers=LOCAL,json={"title":"Second"}).json()["id"]
    base=f"/api/studio/projects/{first}"
    assert client.get(base).json()["context"]=="Original context"
    assert client.get(base).json()["papers"]==[paper]
    note=str(uuid4())
    marker={"id":note,"page":1,"quote":"Read for the work a passage performs.",
            "rects":[{"x":.1,"y":.4,"w":.3,"h":.02}],"color":"green","mark":"highlight","text":"","source":"user"}
    assert client.put(f"/api/papers/{paper}/notes/{note}",headers=LOCAL,json=marker).status_code==200
    search=client.post(f"{base}/sources",headers=LOCAL,json={"text":"passage performs"})
    assert search.json()[0]["quote"]==marker["quote"]
    assert client.put(f"/api/studio/projects/{other}/members/paper/{paper}",headers=LOCAL).status_code==200
    assert client.delete(f"{base}/members/paper/{paper}",headers=LOCAL).status_code==200
    assert client.get(f"/api/studio/projects/{other}").json()["papers"]==[paper]
    assert client.get("/api/papers").json()[0]["id"]==paper
    document=str(uuid4())
    path=f"{base}/documents/{document}"
    data={"id":document,"title":"An argument","kind":"paper","revision":0,
          "content":{"type":"doc","content":[{"type":"paragraph","attrs":{"id":str(uuid4())},
                                            "content":[{"type":"text","text":"A claim"}]}]}}
    assert client.put(path,headers=LOCAL,json=data).json()["revision"]==1
    assert client.put(path,headers=LOCAL,json=data).status_code==409
    version=client.post(path+"/versions",headers=LOCAL,json={"label":"Draft 1"}).json()["id"]
    assert client.put(path,headers=LOCAL,json={**data,"revision":1,"title":"Revised argument"}).status_code==200
    assert client.post(path+"/versions/"+version,headers=LOCAL).json()["title"]=="An argument"
    assert client.get("/api/usage").json()["rows"]==[]
    assert client.put("/api/usage/budget",headers=LOCAL,json={"max_chars":100}).status_code==200
    config(client)
    response=client.post(f"{base}/review",headers=LOCAL,json={"text":"Only this paragraph"})
    assert response.json()=={"error":"budget"}
