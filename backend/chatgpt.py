"""OpenAI's documented local public-client sign-in and plan allowance."""

import base64
import hashlib
import json
import os
import re
import secrets
import subprocess
import time
from dataclasses import dataclass
from tempfile import NamedTemporaryFile
from threading import RLock
from urllib.parse import urlencode, urlsplit
from urllib.request import getproxies, proxy_bypass
from uuid import uuid4

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse

from . import credentials, store

ISSUER = "https://auth.openai.com"
RESOURCE = "https://api.openai.com/v1"
DISCOVERY = ISSUER + "/.well-known/openid-configuration"
USAGE = "https://chatgpt.com/#settings/usage"
AUTH = ISSUER + "/api/accounts/authorize"
TOKEN = ISSUER + "/api/accounts/oauth/token"
ALLOWANCE = "chatgpt.tokens.use.direct"
SCOPES = f"openid profile email offline_access resource.invoke {ALLOWANCE}"
VAULT = "chatgpt-official-local-v1"
CALLBACK = "/auth/callback"
router = APIRouter()
lock = RLock()
issued = re.compile(r"[a-zA-Z0-9_-]{1,200}")


@dataclass(frozen=True)
class Attempt:
    state: str
    nonce: str
    verifier: str
    redirect: str
    expires: float
    client_id: str
    subject: str


def available():
    return bool(os.environ.get("MARGINALIA_DESKTOP_TOKEN") and credentials.available())


def stored():
    raw = credentials.read(VAULT) if available() else ""
    try:
        value = json.loads(raw)
        return value if isinstance(value,dict) else {}
    except ValueError:
        return {}


def persist(profile):
    credentials.write(VAULT,json.dumps(profile,separators=(",",":")))


def has_grant(profile):
    return bool(profile.get("access_token") and ALLOWANCE in profile.get("scopes",[]))


def host_id():
    path = store.DATA / "chatgpt-host-id"
    if path.exists():
        return path.read_text().strip()
    value = uuid4().urn
    with NamedTemporaryFile(dir=store.DATA,mode="w",delete=False) as target:
        target.write(value)
    os.replace(target.name,path)
    return value


def connection_options(url):
    """Use the configured system HTTPS proxy for official OpenAI requests only."""
    parsed = urlsplit(url)
    hostname = parsed.hostname
    if parsed.scheme != "https" or hostname not in {"auth.openai.com", "api.openai.com"} or proxy_bypass(hostname):
        return {}
    proxy = getproxies().get("https")
    return {"proxy": proxy} if proxy else {}


def fetch(method,url,**kwargs):
    with httpx.Client(timeout=12,follow_redirects=False,trust_env=False,**connection_options(url)) as client:
        response = client.request(method,url,**kwargs)
        response.raise_for_status()
        return response


def official_url(value):
    parsed = urlsplit(value)
    return parsed.scheme == "https" and parsed.netloc == "auth.openai.com" and not parsed.fragment


def discover():
    metadata = fetch("GET",DISCOVERY).json()
    if metadata.get("issuer") != ISSUER or not official_url(metadata.get("jwks_uri","")):
        raise ValueError("Identity metadata rejected")
    return metadata


def verify_identity(token,client_id,nonce,subject):
    import jwt
    metadata = discover()
    jwks = fetch("GET",metadata["jwks_uri"]).json()
    header = jwt.get_unverified_header(token)
    if header.get("alg") != "RS256":
        raise ValueError("Unexpected identity signing algorithm")
    keys = [key for key in jwks.get("keys",[]) if key.get("kid")==header.get("kid") and key.get("kty")=="RSA"]
    if len(keys)!=1:
        raise ValueError("Unknown signing key")
    claims = jwt.decode(token,jwt.PyJWK.from_dict(keys[0]).key,algorithms=["RS256"],issuer=ISSUER,
                        audience=client_id,options={"require":["sub","exp","iss","aud","nonce"]})
    if claims["nonce"] != nonce or (subject and claims["sub"]!=subject):
        raise ValueError("Identity did not match this sign-in")
    if isinstance(claims["aud"],list) and len(claims["aud"])>1 and claims.get("azp")!=client_id:
        raise ValueError("Unexpected authorized party")
    return claims


def token_fields(data,previous):
    scopes = data.get("scope")
    if data.get("token_type","").lower()!="bearer" or not isinstance(data.get("access_token"),str):
        raise ValueError("Invalid OAuth response")
    if scopes is not None and not isinstance(scopes,str):
        raise ValueError("Invalid granted scopes")
    return {
        "access_token":data["access_token"], "refresh_token":data.get("refresh_token",previous.get("refresh_token","")),
        "scopes":scopes.split() if scopes is not None else previous.get("scopes",[]),
        "expires":time.time()+min(max(int(data.get("expires_in",0)),0),86400),
    }


def access_token():
    with lock:
        profile = stored()
        if not has_grant(profile):
            raise HTTPException(409,"ChatGPT plan permission has not been granted.")
        if profile["expires"] <= time.time()+60:
            if not profile.get("refresh_token"):
                raise HTTPException(409,"Reconnect your ChatGPT account.")
            try:
                response = fetch("POST",TOKEN,data={"grant_type":"refresh_token", "client_id":profile["client_id"],
                                 "refresh_token":profile["refresh_token"],"resource":RESOURCE}).json()
                profile = {**profile,**token_fields(response,profile)}
                persist(profile)
            except (httpx.HTTPError,ValueError,RuntimeError,KeyError,TypeError):
                raise HTTPException(409,"The ChatGPT session could not refresh. Reconnect to continue.") from None
        if not has_grant(profile):
            raise HTTPException(409,"ChatGPT plan permission has not been granted.")
        return profile["access_token"]


@router.get("/api/chatgpt")
def status(request:Request):
    if not available():
        return {"available":False,"connected":False,"sharing":False}
    with lock:
        profile = stored()
        attempt = getattr(request.app.state,"chatgpt_attempt",None)
        return {"available":True,"connected":bool(profile.get("access_token") and profile.get("subject")),
                "sharing":has_grant(profile),"account":profile.get("email",""),
                "pending":bool(attempt and attempt.expires>time.time()),
                "error":getattr(request.app.state,"chatgpt_error","")}


@router.post("/api/chatgpt/start")
def start(request:Request):
    if not available() or request.url.hostname!="127.0.0.1" or not request.url.port:
        raise HTTPException(409,"Official sign-in requires the macOS desktop application.")
    with lock:
        profile=stored()
        state=secrets.token_urlsafe(32)
        verifier=secrets.token_urlsafe(64)
        attempt=Attempt(state,secrets.token_urlsafe(32),verifier,
                        f"http://127.0.0.1:{request.url.port}{CALLBACK}",time.time()+600,
                        profile.get("client_id",""),profile.get("subject",""))
        request.app.state.chatgpt_attempt=attempt
        request.app.state.chatgpt_error=""
        challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        params={"client_id":attempt.client_id or "dynamic_agent_client","response_type":"code","redirect_uri":attempt.redirect,
                "scope":SCOPES,"resource":RESOURCE,"state":state,"nonce":attempt.nonce,"code_challenge_method":"S256",
                "code_challenge":challenge,"ext_agent_host_id":host_id()}
        if not attempt.client_id:
            params["agent_name_hint"]="Marginalia"
        try:
            subprocess.run(["/usr/bin/open",AUTH+"?"+urlencode(params)],check=True,capture_output=True,timeout=8)
        except (OSError,subprocess.SubprocessError):
            request.app.state.chatgpt_attempt=None
            raise HTTPException(503,"The system browser could not open.") from None
        return {"pending":True}


def callback_message(success):
    return HTMLResponse(
        "<!doctype html><meta charset=utf-8><title>Marginalia</title><h1>Marginalia</h1><p>"
        + ("You can return to Marginalia. 请返回 Marginalia。" if success else "Sign-in did not complete. 请在 Marginalia 重试。")
        + "</p>",status_code=200 if success else 400,headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer"},
    )


@router.get(CALLBACK)
def callback(request:Request):
    if not available():
        return callback_message(False)
    with lock:
        attempt=getattr(request.app.state,"chatgpt_attempt",None)
        params=request.query_params
        if not attempt or attempt.expires<time.time() or len(params.getlist("state"))!=1 or not (
            secrets.compare_digest(params.get("state","").encode(),attempt.state.encode())
        ):
            return callback_message(False)
        request.app.state.chatgpt_attempt=None
        stage="authorization_failed"
        try:
            if params.get("error") or len(params.getlist("code"))!=1 or len(params.getlist("client_id"))>1:
                raise ValueError("Sign in rejected")
            client_id=params.get("client_id",attempt.client_id)
            if not issued.fullmatch(client_id) or client_id=="dynamic_agent_client" or (
                attempt.client_id and client_id!=attempt.client_id
            ):
                raise ValueError("Invalid registration")
            stage="keychain_failed"
            if not attempt.client_id:
                persist({"client_id":client_id})
            stage="exchange_failed"
            data=fetch("POST",TOKEN,data={"grant_type":"authorization_code","client_id":client_id,"code":params["code"],
                       "code_verifier":attempt.verifier,"redirect_uri":attempt.redirect,"resource":RESOURCE}).json()
            stage="identity_failed"
            claims=verify_identity(data["id_token"],client_id,attempt.nonce,attempt.subject)
            profile={"client_id":client_id,"subject":claims["sub"],"email":claims.get("email",""),
                     **token_fields(data,{})}
            stage="keychain_failed"
            persist(profile)
        except httpx.HTTPStatusError as error:
            request.app.state.chatgpt_error=stage if error.response.status_code in {400,401} else "openai_unreachable"
            return callback_message(False)
        except httpx.RequestError:
            request.app.state.chatgpt_error="openai_unreachable"
            return callback_message(False)
        except Exception:  # Keep provider details and credential values out of HTTP diagnostics.
            request.app.state.chatgpt_error=stage
            return callback_message(False)
        return callback_message(True)


@router.get("/api/chatgpt/models")
def models():
    token=access_token()
    try:
        response=fetch("GET",RESOURCE+"/models",headers={"Authorization":f"Bearer {token}"}).json()
        return [{"id":model["slug"],"name":model.get("display_name") or model["slug"]}
                for model in response.get("models",[]) if model.get("visibility")=="list" and model.get("slug")]
    except (httpx.HTTPError,ValueError,TypeError):
        raise HTTPException(502,"ChatGPT model discovery failed.") from None


@router.post("/api/chatgpt/usage")
def usage():
    if not available():
        raise HTTPException(409,"Open ChatGPT usage in your browser.")
    subprocess.run(["/usr/bin/open",USAGE],check=True,capture_output=True,timeout=8)
    return {"ok":True}


@router.post("/api/chatgpt/signout")
def signout(request:Request):
    if not available():
        return {"revoked":False}
    with lock:
        request.app.state.chatgpt_attempt=None
        profile=stored()
        revoked=False
        if profile.get("refresh_token"):
            for attempt in range(2):
                try:
                    endpoint=discover().get("revocation_endpoint","")
                    if not official_url(endpoint):
                        break
                    fetch("POST",endpoint,data={"token":profile["refresh_token"],"token_type_hint":"refresh_token",
                                               "client_id":profile["client_id"]})
                    revoked=True
                    break
                except (httpx.HTTPError,ValueError):
                    if not attempt:
                        time.sleep(.3)
        persist({key:profile[key] for key in ("client_id","subject") if key in profile})
        return {"revoked":revoked}
