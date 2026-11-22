"""Sign in with Google through Supabase Auth, against a fake Supabase that enforces PKCE like the real one."""
from __future__ import annotations

import base64
import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

import httpx
import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.config import get_settings
from app.core import supabase_auth
from app.models import User
from tests.conftest import DEFAULT_PASSWORD
from tests.helpers import audit, upload

SUPA = "https://fake.supabase.co"
PUBLISHABLE = "sb_publishable_test"
FRONTEND = "http://frontend.test"


class FakeSupabase:
    """Just enough of GoTrue: single-use codes, S256 PKCE verification, apikey check."""

    def __init__(self) -> None:
        self.codes: dict[str, dict] = {}
        self.exchanges: list[dict] = []

    def register(self, code: str, challenge: str, user: dict) -> None:
        self.codes[code] = {"challenge": challenge, "user": user}

    def handler(self, request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/auth/v1/token" and request.url.params["grant_type"] == "pkce", request.url
        if request.headers.get("apikey") != PUBLISHABLE:
            return httpx.Response(401, json={"message": "Invalid API key"})
        body = json.loads(request.content)
        self.exchanges.append(body)
        entry = self.codes.pop(body["auth_code"], None)  # codes are single-use
        if entry is None:
            return httpx.Response(400, json={"error": "invalid_grant", "error_description": "invalid flow state"})
        digest = base64.urlsafe_b64encode(hashlib.sha256(body["code_verifier"].encode()).digest()).rstrip(b"=").decode()
        if digest != entry["challenge"]:
            return httpx.Response(400, json={"error": "invalid_grant", "error_description": "code challenge does not match previously saved code verifier"})
        return httpx.Response(200, json={"access_token": "supabase-access-token", "token_type": "bearer", "user": entry["user"]})


def google_user(email: str = "gina@example.com", name: str = "Gina Google", **over) -> dict:
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "email_confirmed_at": "2026-11-22T10:00:00Z",
        "app_metadata": {"provider": "google", "providers": ["google"]},
        "user_metadata": {"full_name": name, "email_verified": True},
    }
    user.update(over)
    return user


@pytest.fixture()
def google(client, monkeypatch) -> FakeSupabase:
    monkeypatch.setenv("SUPABASE_URL", SUPA)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE)
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")
    get_settings.cache_clear()
    fake = FakeSupabase()
    supabase_auth.set_transport(httpx.MockTransport(fake.handler))
    return fake


def start(client, **params):
    return client.get("/api/auth/google/start", params=params, follow_redirects=False)


def complete(client, fake: FakeSupabase, user: dict | None = None, code: str = "code-1", **start_params):
    """Run the whole dance and return the callback response (the 'user pressed Continue with Google' path)."""
    r = start(client, **start_params)
    assert r.status_code == 302, r.text
    challenge = parse_qs(urlparse(r.headers["location"]).query)["code_challenge"][0]
    fake.register(code, challenge, user or google_user())
    return client.get("/api/auth/google/callback", params={"code": code}, follow_redirects=False)


def token_of(response) -> str:
    location = response.headers["location"]
    assert location.startswith(f"{FRONTEND}/auth/callback"), location
    return location.split("#token=")[1]


class Bearer:
    """Just enough of the `Account` fixture (an `.h` header dict) for the audit/upload helpers."""

    def __init__(self, token: str) -> None:
        self.h = {"Authorization": f"Bearer {token}"}


def me(client, token: str):
    return client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})


# ----------------------------------------------------------------------------- availability


def test_google_is_offered_only_when_supabase_auth_is_configured(client, monkeypatch):
    assert client.get("/api/auth/providers").json() == {"google": False}
    r = start(client)
    assert r.status_code == 302 and r.headers["location"] == f"{FRONTEND}/login?error=google_unavailable"
    monkeypatch.setenv("SUPABASE_URL", SUPA)
    get_settings.cache_clear()
    assert client.get("/api/auth/providers").json() == {"google": False}  # the key is missing too
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE)
    get_settings.cache_clear()
    assert client.get("/api/auth/providers").json() == {"google": True}


# ----------------------------------------------------------------------------- start


def test_start_sends_the_browser_to_supabase_with_a_pkce_challenge_and_sets_a_locked_down_cookie(client, google):
    r = start(client)
    assert r.status_code == 302
    url = urlparse(r.headers["location"])
    q = parse_qs(url.query)
    assert f"{url.scheme}://{url.netloc}{url.path}" == f"{SUPA}/auth/v1/authorize"
    assert q["provider"] == ["google"] and q["code_challenge_method"] == ["s256"]
    assert q["redirect_to"] == [f"{FRONTEND}/api/auth/google/callback"]
    assert len(q["code_challenge"][0]) == 43  # base64url(sha256), unpadded

    cookie = r.headers["set-cookie"].lower()
    assert "ss_oauth=" in cookie and "httponly" in cookie and "samesite=lax" in cookie and "path=/api/auth/google" in cookie
    assert "max-age=600" in cookie
    verifier, _ = supabase_auth.read_flow_cookie(r.cookies["ss_oauth"])
    assert 43 <= len(verifier) <= 128
    expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    assert q["code_challenge"] == [expected]  # the challenge really is S256(verifier)


def test_every_start_uses_a_fresh_verifier(client, google):
    a, b = start(client), start(client)
    assert parse_qs(urlparse(a.headers["location"]).query)["code_challenge"] != parse_qs(urlparse(b.headers["location"]).query)["code_challenge"]


def test_the_flow_cookie_is_never_a_valid_session_token(client, google):
    r = start(client)
    assert me(client, r.cookies["ss_oauth"]).status_code == 401  # no "sub" claim, wrong type
    client.post("/api/auth/register", json={"email": "x@example.com", "full_name": "X Y", "password": DEFAULT_PASSWORD})
    token = client.post("/api/auth/login", json={"email": "x@example.com", "password": DEFAULT_PASSWORD}).json()["access_token"]
    with pytest.raises(supabase_auth.OAuthError):
        supabase_auth.read_flow_cookie(token)  # and a session token is not a flow cookie


# ----------------------------------------------------------------------------- successful sign-in


def test_first_google_sign_in_creates_a_passwordless_account_and_issues_our_session(client, google, db):
    ident = google_user("Gina@Example.com", "Gina   Google")
    r = complete(client, google, ident)
    assert r.status_code == 302
    token = token_of(r)

    profile = me(client, token).json()
    assert profile["email"] == "gina@example.com" and profile["full_name"] == "Gina Google" and profile["role"] == "user"
    assert profile["has_password"] is False and profile["google_linked"] is True
    assert profile["preferences"]["default_expiry"] == "7d"

    row = db.scalar(select(User).where(User.email == "gina@example.com"))
    assert str(row.supabase_user_id) == ident["id"] and row.password_hash.startswith("!")
    assert "ss_oauth" in r.headers["set-cookie"] and 'max-age=0' in r.headers["set-cookie"].lower()  # flow cookie cleared
    ev = audit(client, Bearer(token))[0]
    assert ev["action"] == "LOGIN_SUCCESS" and ev["details"]["method"] == "google"
    # the same token works everywhere else in the API
    assert upload(client, Bearer(token), "from-google.txt", b"hi").status_code == 201


def test_the_exchange_sends_the_publishable_key_and_the_verifier_not_the_secret_key(client, google):
    complete(client, google)
    (body,) = google.exchanges
    assert set(body) == {"auth_code", "code_verifier"} and body["auth_code"] == "code-1"


def test_signing_in_again_reuses_the_same_account(client, google, db):
    ident = google_user()
    first = token_of(complete(client, google, ident, code="c1"))
    second = token_of(complete(client, google, ident, code="c2"))
    assert len(db.scalars(select(User)).all()) == 1
    profile = me(client, second).json()
    assert profile["last_login_at"] is not None  # the first Google sign-in is now the "previous" one
    assert me(client, first).status_code == 200  # earlier sessions are not disturbed


def test_a_name_is_derived_when_google_gives_none(client, google):
    ident = google_user("zed@example.com", "")
    ident["user_metadata"] = {"email_verified": True}
    assert me(client, token_of(complete(client, google, ident))).json()["full_name"] == "zed"


def test_next_path_is_carried_through_and_open_redirects_are_dropped(client, google):
    assert complete(client, google, next="/app/files/mine?q=x", code="a").headers["location"].startswith(f"{FRONTEND}/auth/callback?next=/app/files/mine%3Fq%3Dx#token=")
    for evil in ("//evil.example/x", "https://evil.example", "app/files", "/ok\\evil", "/" + "a" * 300):
        loc = complete(client, google, google_user(email=f"{uuid.uuid4().hex[:6]}@example.com"), code=uuid.uuid4().hex, next=evil).headers["location"]
        assert loc.startswith(f"{FRONTEND}/auth/callback#token="), (evil, loc)


# ----------------------------------------------------------------------------- refusals


def test_an_existing_password_account_is_never_merged_with_a_google_login(client, google, db, alice):
    r = complete(client, google, google_user(alice.email, "Not Alice"))
    assert r.headers["location"] == f"{FRONTEND}/login?error=google_email_exists"
    assert db.scalar(select(User).where(User.email == alice.email)).supabase_user_id is None  # not linked
    assert len(db.scalars(select(User)).all()) == 1  # and no second account was created
    # the owner sees the attempt, and their password still works
    refused = [e for e in audit(client, alice, category="alerts") if e["action"] == "LOGIN_FAILED"]
    assert refused and "already has a password account" in refused[0]["details"]["reason"] and refused[0]["details"]["method"] == "google"
    assert client.post("/api/auth/login", json={"email": alice.email, "password": alice.password}).status_code == 200


@pytest.mark.parametrize(
    "mutation",
    [
        {"email_confirmed_at": None, "user_metadata": {"full_name": "X Y", "email_verified": False}},
        {"app_metadata": {"provider": "email", "providers": ["email"]}},
    ],
)
def test_unverified_emails_and_non_google_identities_are_refused(client, google, db, mutation):
    r = complete(client, google, google_user(**mutation))
    assert r.headers["location"] == f"{FRONTEND}/login?error=google_email_unverified"
    assert db.scalars(select(User)).all() == []


def test_cancelling_at_google_returns_to_login(client, google):
    r = client.get("/api/auth/google/callback", params={"error": "access_denied", "error_description": "User denied"}, follow_redirects=False)
    assert r.headers["location"] == f"{FRONTEND}/login?error=google_denied"
    r = client.get("/api/auth/google/callback", params={"error": "server_error"}, follow_redirects=False)
    assert r.headers["location"] == f"{FRONTEND}/login?error=google_failed"


def test_callback_without_the_flow_cookie_or_code_is_refused(client, google):
    assert client.get("/api/auth/google/callback", params={"code": "abc"}, follow_redirects=False).headers["location"].endswith("error=google_failed")
    start(client)
    assert client.get("/api/auth/google/callback", follow_redirects=False).headers["location"].endswith("error=google_failed")  # no code
    assert google.exchanges == []  # nothing was sent to Supabase


def test_tampered_and_expired_flow_cookies_are_refused(client, google):
    start(client)
    client.cookies.set("ss_oauth", "garbage", path="/api/auth/google")
    assert client.get("/api/auth/google/callback", params={"code": "abc"}, follow_redirects=False).headers["location"].endswith("error=google_failed")
    s = get_settings()
    stale = jwt.encode({"typ": "oauth", "v": "v" * 64, "n": "", "exp": int((datetime.now(timezone.utc) - timedelta(minutes=1)).timestamp())}, s.jwt_secret, algorithm="HS256")
    client.cookies.set("ss_oauth", stale, path="/api/auth/google")
    assert client.get("/api/auth/google/callback", params={"code": "abc"}, follow_redirects=False).headers["location"].endswith("error=google_failed")
    forged = jwt.encode({"typ": "oauth", "v": "v" * 64, "n": "", "exp": int((datetime.now(timezone.utc) + timedelta(minutes=5)).timestamp())}, "attacker-secret-" * 4, algorithm="HS256")
    client.cookies.set("ss_oauth", forged, path="/api/auth/google")
    assert client.get("/api/auth/google/callback", params={"code": "abc"}, follow_redirects=False).headers["location"].endswith("error=google_failed")
    assert google.exchanges == []


def test_login_csrf_an_attackers_code_cannot_be_completed_in_the_victims_browser(client, google, db):
    attacker = TestClient(client.app)  # separate cookie jar
    r = start(attacker)
    challenge = parse_qs(urlparse(r.headers["location"]).query)["code_challenge"][0]
    google.register("attackers-code", challenge, google_user("attacker@example.com"))

    victim = TestClient(client.app)
    start(victim)  # the victim has their own flow cookie, with a different verifier
    out = victim.get("/api/auth/google/callback", params={"code": "attackers-code"}, follow_redirects=False)
    assert out.headers["location"].endswith("error=google_failed") and "#token=" not in out.headers["location"]
    assert db.scalars(select(User)).all() == []  # nobody was signed in or created


def test_codes_are_single_use(client, google):
    r = start(client)
    challenge = parse_qs(urlparse(r.headers["location"]).query)["code_challenge"][0]
    google.register("once", challenge, google_user())
    cookies = dict(client.cookies)
    assert "#token=" in client.get("/api/auth/google/callback", params={"code": "once"}, follow_redirects=False).headers["location"]
    for k, v in cookies.items():
        client.cookies.set(k, v, path="/api/auth/google")  # replay with the old cookie
    assert client.get("/api/auth/google/callback", params={"code": "once"}, follow_redirects=False).headers["location"].endswith("error=google_failed")


def test_supabase_outages_and_bad_keys_end_on_the_login_page(client, google, monkeypatch):
    def down(_request):
        raise httpx.ConnectError("boom")

    supabase_auth.set_transport(httpx.MockTransport(down))
    start(client)
    assert client.get("/api/auth/google/callback", params={"code": "x"}, follow_redirects=False).headers["location"].endswith("error=google_failed")
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "wrong-key")
    get_settings.cache_clear()
    supabase_auth.set_transport(httpx.MockTransport(google.handler))
    start(client)
    assert client.get("/api/auth/google/callback", params={"code": "x"}, follow_redirects=False).headers["location"].endswith("error=google_failed")


def test_disabled_and_locked_accounts_cannot_use_google(client, google, db):
    ident = google_user()
    complete(client, google, ident, code="c1")
    db.execute(update(User).values(is_active=False))
    db.commit()
    assert complete(client, google, ident, code="c2").headers["location"].endswith("error=account_disabled")
    db.execute(update(User).values(is_active=True, locked_until=datetime.now(timezone.utc) + timedelta(minutes=10)))
    db.commit()
    assert complete(client, google, ident, code="c3").headers["location"].endswith("error=account_locked")


# ----------------------------------------------------------------------------- a Google account and passwords


@pytest.fixture()
def gina(client, google):
    return token_of(complete(client, google, google_user()))


def test_a_google_only_account_cannot_be_logged_into_with_any_password(client, gina):
    # includes guesses shaped like the "unusable" marker itself: nothing may ever verify against it
    for guess in ("!", "Anything12345", "!" + "0" * 64, "x" * 12):
        r = client.post("/api/auth/login", json={"email": "gina@example.com", "password": guess})
        assert r.status_code == 401 and r.json() == {"detail": "Invalid email or password"}, guess


def test_change_password_is_refused_without_a_password_and_the_message_says_what_to_do(client, gina):
    r = client.post("/api/auth/change-password", headers={"Authorization": f"Bearer {gina}"}, json={"current_password": "x", "new_password": "BrandNewPass42"})
    assert r.status_code == 400 and "Forgot password" in r.json()["detail"]


def test_a_google_user_can_add_a_password_with_forgot_password(client, gina, monkeypatch):
    sent = []
    monkeypatch.setattr("app.routers.auth.send_email", lambda to, subject, text: sent.append(text))
    client.post("/api/auth/forgot-password", json={"email": "gina@example.com"})
    token = sent[-1].split("token=")[1].split()[0]
    assert client.post("/api/auth/reset-password", json={"token": token, "new_password": "NowIHaveOne42"}).status_code == 200
    assert me(client, gina).status_code == 401  # the reset ended the old session
    login = client.post("/api/auth/login", json={"email": "gina@example.com", "password": "NowIHaveOne42"})
    assert login.status_code == 200
    profile = me(client, login.json()["access_token"]).json()
    assert profile["has_password"] is True and profile["google_linked"] is True  # both ways in now


def test_deleting_a_google_account_needs_no_password_and_removes_the_supabase_identity(client, google, monkeypatch, db):
    deleted = []
    monkeypatch.setattr("app.services.files.delete_supabase_user", lambda uid: deleted.append(uid))
    ident = google_user()
    token = token_of(complete(client, google, ident))
    h = {"Authorization": f"Bearer {token}"}
    assert client.request("DELETE", "/api/auth/me", headers=h, json={"confirm": "nope"}).status_code == 422
    r = client.request("DELETE", "/api/auth/me", headers=h, json={"confirm": "DELETE"})
    assert r.status_code == 204 and deleted == [uuid.UUID(ident["id"])]
    assert db.scalars(select(User)).all() == []
    # signing in with Google again simply creates a fresh account
    again = complete(client, google, ident, code="again")
    assert "#token=" in again.headers["location"]


def test_password_accounts_still_need_their_password_to_delete(client, alice, monkeypatch):
    called = []
    monkeypatch.setattr("app.services.files.delete_supabase_user", lambda uid: called.append(uid))
    assert client.request("DELETE", "/api/auth/me", headers=alice.h, json={"confirm": "DELETE"}).status_code == 400
    assert client.request("DELETE", "/api/auth/me", headers=alice.h, json={"password": alice.password, "confirm": "DELETE"}).status_code == 204
    assert called == []  # no Supabase identity to remove


def test_supabase_cleanup_failures_never_block_account_deletion(client, google, monkeypatch):
    class Boom:
        def __init__(self, *a): pass

        class auth:  # noqa: N801
            class admin:  # noqa: N801
                @staticmethod
                def delete_user(_id):
                    raise RuntimeError("supabase is down")

    import supabase

    monkeypatch.setattr(supabase, "create_client", lambda url, key: Boom())
    token = token_of(complete(client, google, google_user()))
    r = client.request("DELETE", "/api/auth/me", headers={"Authorization": f"Bearer {token}"}, json={"confirm": "DELETE"})
    assert r.status_code == 204


def test_supabase_cleanup_uses_the_admin_api_with_the_secret_key(google, monkeypatch):
    import supabase

    calls = {}

    class Admin:
        @staticmethod
        def delete_user(uid):
            calls["deleted"] = uid

    class Client:
        auth = type("A", (), {"admin": Admin})

    monkeypatch.setattr(supabase, "create_client", lambda url, key: calls.update(url=url, key=key) or Client())
    uid = uuid.uuid4()
    supabase_auth.delete_supabase_user(uid)
    assert calls == {"url": SUPA, "key": "sb_secret_test", "deleted": str(uid)}


def test_oauth_endpoints_are_rate_limited(client, google, monkeypatch):
    from app.core import ratelimit

    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    get_settings.cache_clear()
    ratelimit.reset_all()
    codes = [start(client).status_code for _ in range(22)]
    assert codes[:20] == [302] * 20 and codes[20:] == [429, 429]
