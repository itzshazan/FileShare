"""Google sign-in through Supabase Auth, driven entirely by this server (PKCE flow).

The browser never talks to Supabase: it only visits our /api/auth/google/* URLs.

  1. start     we create a PKCE verifier/challenge, keep the verifier in a signed HttpOnly cookie, and send the
               browser to Supabase's /auth/v1/authorize (which sends it on to Google).
  2. callback  Supabase redirects back with ?code=...; we exchange the code for the user at
               POST /auth/v1/token?grant_type=pkce using the cookie's verifier. Because the verifier lives in the
               user's own cookie, a code obtained in someone else's browser cannot be completed here (login CSRF).

Passwords stay with us (Argon2id); Supabase is used for the Google identity only.
"""
from __future__ import annotations

import base64
import hashlib
import logging
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
import jwt

from app.config import get_settings

log = logging.getLogger(__name__)

FLOW_COOKIE = "ss_oauth"
FLOW_COOKIE_PATH = "/api/auth/google"
FLOW_MINUTES = 10

_transport: httpx.BaseTransport | None = None


def set_transport(transport: httpx.BaseTransport | None) -> None:
    """Inject an HTTP transport (tests use a fake Supabase)."""
    global _transport
    _transport = transport


class OAuthError(Exception):
    """The Google/Supabase exchange failed; `code` is the short error code shown on the login page."""

    def __init__(self, code: str, message: str = "") -> None:
        super().__init__(message or code)
        self.code = code


@dataclass(frozen=True, slots=True)
class GoogleIdentity:
    supabase_id: uuid.UUID
    email: str
    full_name: str
    email_verified: bool
    provider: str


# ----------------------------------------------------------------------------- PKCE


def new_pkce() -> tuple[str, str]:
    """(verifier, S256 challenge). The verifier is 43-128 URL-safe characters, as RFC 7636 requires."""
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


def callback_url() -> str:
    """Where Supabase sends the browser back. It is served on the frontend's origin (Vite proxy / Vercel rewrite),
    so the flow cookie is first-party. This exact URL must be in Supabase's Redirect URLs allow-list."""
    return f"{get_settings().frontend_url.rstrip('/')}/api/auth/google/callback"


def authorize_url(challenge: str) -> str:
    s = get_settings()
    query = urlencode({"provider": "google", "redirect_to": callback_url(), "code_challenge": challenge, "code_challenge_method": "s256"})
    return f"{s.supabase_url.rstrip('/')}/auth/v1/authorize?{query}"


# ----------------------------------------------------------------------------- flow cookie (signed, short-lived)


def sign_flow_cookie(verifier: str, next_path: str) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    # No "sub" claim: this token can never be accepted as an access token (and vice versa: it requires typ=oauth).
    payload = {"typ": "oauth", "v": verifier, "n": next_path, "exp": int((now + timedelta(minutes=FLOW_MINUTES)).timestamp())}
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def read_flow_cookie(token: str) -> tuple[str, str]:
    s = get_settings()
    try:
        data = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm], options={"require": ["exp"]})
    except jwt.InvalidTokenError as exc:
        raise OAuthError("google_failed", "Invalid or expired sign-in cookie") from exc
    if data.get("typ") != "oauth" or not data.get("v"):
        raise OAuthError("google_failed", "Not a sign-in cookie")
    return str(data["v"]), str(data.get("n") or "")


def safe_next(path: str | None) -> str:
    """Only same-site absolute paths survive (no open redirects)."""
    if not path or len(path) > 200 or not path.startswith("/") or path.startswith("//") or "\\" in path or "\n" in path or "\r" in path:
        return ""
    return path


# ----------------------------------------------------------------------------- exchange


def exchange_code(code: str, verifier: str) -> GoogleIdentity:
    s = get_settings()
    try:
        with httpx.Client(timeout=10, transport=_transport) as http:
            r = http.post(
                f"{s.supabase_url.rstrip('/')}/auth/v1/token",
                params={"grant_type": "pkce"},
                headers={"apikey": s.supabase_publishable_key},
                json={"auth_code": code, "code_verifier": verifier},
            )
    except httpx.HTTPError as exc:
        log.warning("Supabase Auth unreachable: %s", exc)
        raise OAuthError("google_failed", "Supabase Auth unreachable") from exc
    if r.status_code != 200:
        log.warning("Supabase rejected the code exchange (HTTP %s): %s", r.status_code, r.text[:200])
        raise OAuthError("google_failed", f"HTTP {r.status_code}")
    try:
        user = r.json()["user"]
        meta = user.get("user_metadata") or {}
        email = str(user["email"]).strip().lower()
        verified = bool(user.get("email_confirmed_at")) or meta.get("email_verified") is True
        provider = str((user.get("app_metadata") or {}).get("provider") or "")
        name = " ".join(str(meta.get("full_name") or meta.get("name") or email.split("@")[0]).split())
        return GoogleIdentity(supabase_id=uuid.UUID(str(user["id"])), email=email, full_name=name[:120] if len(name) >= 2 else email.split("@")[0][:120], email_verified=verified, provider=provider)
    except (KeyError, ValueError, TypeError, AttributeError) as exc:
        raise OAuthError("google_failed", "Unexpected response from Supabase Auth") from exc


# ----------------------------------------------------------------------------- cleanup


def delete_supabase_user(supabase_id: uuid.UUID) -> None:
    """Remove the Google identity from Supabase when the account is deleted. Best effort: failures are logged."""
    s = get_settings()
    if not (s.supabase_url and s.supabase_secret_key):
        log.warning("Supabase admin credentials missing: the auth.users row %s was not deleted", supabase_id)
        return
    try:
        from supabase import create_client

        create_client(s.supabase_url, s.supabase_secret_key).auth.admin.delete_user(str(supabase_id))
    except Exception:  # noqa: BLE001 - never block an account deletion on the remote cleanup
        log.exception("Could not delete Supabase auth user %s", supabase_id)
