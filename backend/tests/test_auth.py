"""Registration, login, lockout, sessions, password change/reset, account deletion."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt
import pytest
from sqlalchemy import select, update

from app.config import get_settings
from app.core import ratelimit
from app.models import AuditLog, Notification, PasswordResetToken, StoredFile, User
from tests.conftest import DEFAULT_PASSWORD
from tests.helpers import actions, notifications, share, upload


def register(client, **over):
    body = {"email": "dave@example.com", "full_name": "Dave Smith", "password": DEFAULT_PASSWORD, **over}
    return client.post("/api/auth/register", json=body)


def login(client, email="alice@example.com", password=DEFAULT_PASSWORD, **kw):
    return client.post("/api/auth/login", json={"email": email, "password": password}, **kw)


# ----------------------------------------------------------------------------- register


def test_register_creates_account_with_argon2id_hash(client, db):
    r = register(client, email="  Dave@Example.COM ", full_name="  Dave   Smith ")
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == "dave@example.com" and body["full_name"] == "Dave Smith" and body["role"] == "user"
    assert "password" not in body and "password_hash" not in body
    assert body["last_login_at"] is None and body["failed_attempts_since_login"] == 0
    assert body["preferences"]["default_expiry"] == "7d"
    user = db.scalar(select(User).where(User.email == "dave@example.com"))
    assert user.password_hash.startswith("$argon2id$") and DEFAULT_PASSWORD not in user.password_hash


def test_register_duplicate_email_is_409_case_insensitive(client):
    assert register(client).status_code == 201
    r = register(client, email="DAVE@example.com")
    assert r.status_code == 409 and r.json()["detail"] == "Email already registered"


@pytest.mark.parametrize(
    "overrides, field, message",
    [
        ({"password": "short1"}, "password", "at least 10"),
        ({"password": "onlyletterslong"}, "password", "letters and numbers"),
        ({"password": "1234567890123"}, "password", "letters and numbers"),
        ({"email": "dave2024@example.com", "password": "Dave2024@Example.com"}, "password", "must not be your email"),
        ({"password": "a1" * 80}, "password", "at most 128"),
        ({"email": "not-an-email"}, "email", "valid email"),
        ({"email": "a@b"}, "email", "valid email"),
        ({"full_name": "D"}, "full_name", "2–120"),
        ({"full_name": "x" * 121}, "full_name", "2–120"),
    ],
)
def test_register_validation_errors_name_the_field(client, overrides, field, message):
    r = register(client, **overrides)
    assert r.status_code == 422
    errors = r.json()["detail"]
    assert isinstance(errors, list)
    match = [e for e in errors if e["loc"][-1] == field]
    assert match and message in match[0]["msg"], errors
    assert "Value error" not in match[0]["msg"]


def test_register_missing_fields_is_422(client):
    r = client.post("/api/auth/register", json={})
    assert r.status_code == 422 and {e["loc"][-1] for e in r.json()["detail"]} == {"full_name", "email", "password"}


# ----------------------------------------------------------------------------- login & session


def test_login_returns_a_bearer_token_that_authenticates(client, alice):
    r = login(client)
    body = r.json()
    assert r.status_code == 200 and body["token_type"] == "bearer" and body["expires_in"] == 30 * 60
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["email"] == "alice@example.com"


def test_wrong_password_and_unknown_email_look_identical(client, alice):
    wrong = login(client, password="WrongPassword1")
    unknown = login(client, email="nobody@example.com")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Invalid email or password"}


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer nonsense"}, {"Authorization": "Basic abc"}, {"Authorization": "Bearer "}])
def test_protected_routes_reject_missing_or_bad_tokens(client, headers):
    r = client.get("/api/auth/me", headers=headers)
    assert r.status_code == 401 and r.headers["www-authenticate"] == "Bearer"


def _token(alice, **claims) -> str:
    s = get_settings()
    payload = {"sub": str(alice.id), "iat": int(datetime.now(timezone.utc).timestamp()), "exp": int((datetime.now(timezone.utc) + timedelta(minutes=5)).timestamp())}
    payload.update(claims)
    return jwt.encode(payload, s.jwt_secret, algorithm="HS256")


def test_expired_forged_and_alg_none_tokens_are_rejected(client, alice, db):
    past = int((datetime.now(timezone.utc) - timedelta(minutes=1)).timestamp())
    user = db.get(User, alice.id)
    from app.core.security import password_stamp

    stamp = password_stamp(user)
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {_token(alice, exp=past, pwd=stamp)}"}).status_code == 401
    good = _token(alice, pwd=stamp)
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {good}"}).status_code == 200
    forged = jwt.encode({"sub": str(alice.id), "exp": past + 600, "iat": past, "pwd": stamp}, "another-secret-" * 4, algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401
    none_alg = jwt.encode({"sub": str(alice.id), "exp": past + 600, "iat": past, "pwd": stamp}, None, algorithm="none")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {none_alg}"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {_token(alice, pwd=stamp + 1)}"}).status_code == 401  # stale password stamp


def test_token_for_a_deleted_or_disabled_user_stops_working(client, alice, db):
    db.execute(update(User).where(User.id == alice.id).values(is_active=False))
    db.commit()
    assert client.get("/api/auth/me", headers=alice.h).status_code == 401
    assert login(client).status_code == 401


def test_last_login_and_failed_attempts_reflect_the_previous_session(client, signup):
    first = signup()  # session 1: there is no previous session
    me = client.get("/api/auth/me", headers=first.h).json()
    assert me["last_login_at"] is None and me["failed_attempts_since_login"] == 0

    for _ in range(2):  # two wrong passwords between session 1 and session 2
        assert login(client, password="WrongPassword1").status_code == 401
    second = {"Authorization": f"Bearer {login(client).json()['access_token']}"}
    me = client.get("/api/auth/me", headers=second).json()
    assert me["last_login_at"] is not None  # session 1 is now the "last login"
    assert me["failed_attempts_since_login"] == 2

    third = {"Authorization": f"Bearer {login(client).json()['access_token']}"}
    me = client.get("/api/auth/me", headers=third).json()
    assert me["failed_attempts_since_login"] == 0  # nothing went wrong since session 2


def test_logout_is_audited(client, alice):
    assert client.post("/api/auth/logout", headers=alice.h).status_code == 200
    assert "LOGOUT" in actions(client, alice, category="sign-ins")


def test_refresh_issues_a_new_working_token(client, alice):
    r = client.post("/api/auth/refresh", headers=alice.h)
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"}).status_code == 200


# ----------------------------------------------------------------------------- lockout


def test_five_failures_lock_the_account_for_fifteen_minutes(client, alice, db):
    for i in range(4):
        r = login(client, password="WrongPassword1")
        assert r.status_code == 401, i
    r = login(client, password="WrongPassword1")
    assert r.status_code == 423 and r.headers["retry-after"] == str(15 * 60)
    assert "locked" in r.json()["detail"].lower()
    # even the right password is refused while locked
    r = login(client)
    assert r.status_code == 423 and 0 < int(r.headers["retry-after"]) <= 15 * 60

    found = actions(client, alice, category="alerts")
    assert "ACCOUNT_LOCKED" in found and found.count("LOGIN_FAILED") == 5
    assert any(n["type"] == "SECURITY_ALERT" and "locked" in n["title"].lower() for n in notifications(client, alice))

    # lock expires -> login works again and the counter starts from zero
    db.execute(update(User).where(User.id == alice.id).values(locked_until=datetime.now(timezone.utc) - timedelta(seconds=1)))
    db.commit()
    assert login(client).status_code == 200
    for _ in range(4):
        assert login(client, password="WrongPassword1").status_code == 401


def test_a_successful_login_resets_the_failure_counter(client, alice):
    for _ in range(4):
        login(client, password="WrongPassword1")
    assert login(client).status_code == 200
    for _ in range(4):
        assert login(client, password="WrongPassword1").status_code == 401  # would be 423 if the counter had not reset


def test_unknown_email_failures_do_not_lock_anyone(client, alice):
    for _ in range(8):
        assert login(client, email="ghost@example.com").status_code == 401
    assert login(client).status_code == 200


# ----------------------------------------------------------------------------- profile & preferences


def test_update_profile_and_merge_preferences(client, alice):
    r = client.patch("/api/auth/me", headers=alice.h, json={"full_name": "  Alice   B  ", "preferences": {"default_expiry": "1d", "notify_downloads": False}})
    assert r.status_code == 200
    body = r.json()
    assert body["full_name"] == "Alice B"
    assert body["preferences"]["default_expiry"] == "1d" and body["preferences"]["notify_downloads"] is False
    assert body["preferences"]["notify_security"] is True  # untouched keys survive
    r = client.patch("/api/auth/me", headers=alice.h, json={"preferences": {"notify_security": False}})
    assert r.json()["preferences"]["notify_downloads"] is False and r.json()["preferences"]["notify_security"] is False


@pytest.mark.parametrize("body", [{"preferences": {"default_expiry": "forever"}}, {"preferences": {"unknown": True}}, {"full_name": "A"}])
def test_update_profile_rejects_invalid_values(client, alice, body):
    assert client.patch("/api/auth/me", headers=alice.h, json=body).status_code == 422


# ----------------------------------------------------------------------------- change password


def test_change_password_signs_out_other_sessions(client, alice):
    other = login(client).json()["access_token"]  # a second session
    r = client.post("/api/auth/change-password", headers=alice.h, json={"current_password": alice.password, "new_password": "BrandNewPass42"})
    assert r.status_code == 200 and r.json() == {"detail": "Password updated"}
    for headers in (alice.h, {"Authorization": f"Bearer {other}"}):
        assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert login(client, password=alice.password).status_code == 401
    assert login(client, password="BrandNewPass42").status_code == 200
    token = login(client, password="BrandNewPass42").json()["access_token"]
    events = client.get("/api/audit", headers={"Authorization": f"Bearer {token}"}, params={"category": "sign-ins", "range": "all"}).json()["items"]
    assert "PASSWORD_CHANGED" in [e["action"] for e in events]


@pytest.mark.parametrize(
    "body, status, field",
    [
        ({"current_password": "WrongOne12345", "new_password": "BrandNewPass42"}, 400, None),
        ({"current_password": DEFAULT_PASSWORD, "new_password": "short1"}, 422, "new_password"),
        ({"current_password": DEFAULT_PASSWORD, "new_password": "allletterspassword"}, 422, "new_password"),
        ({"current_password": DEFAULT_PASSWORD, "new_password": DEFAULT_PASSWORD}, 422, "new_password"),
        ({"current_password": DEFAULT_PASSWORD, "new_password": "alice@example.com"}, 422, "new_password"),
    ],
)
def test_change_password_rejections(client, alice, body, status, field):
    r = client.post("/api/auth/change-password", headers=alice.h, json=body)
    assert r.status_code == status, r.text
    if field:
        assert r.json()["detail"][0]["loc"][-1] == field
    assert client.get("/api/auth/me", headers=alice.h).status_code == 200  # still signed in


# ----------------------------------------------------------------------------- delete account


def test_delete_account_removes_everything_and_anonymises_the_audit_log(client, alice, bob, db, blob_dir):
    mine = upload(client, alice, "mine.txt", b"alice data").json()
    theirs = upload(client, bob, "bobs.txt", b"bob data").json()
    share(client, alice, mine["id"], bob.email)
    share(client, bob, theirs["id"], alice.email)
    assert len(list(blob_dir.rglob("*.enc"))) == 2

    bad = client.request("DELETE", "/api/auth/me", headers=alice.h, json={"password": alice.password, "confirm": "delete"})
    assert bad.status_code == 422 and bad.json()["detail"][0]["loc"][-1] == "confirm"
    bad = client.request("DELETE", "/api/auth/me", headers=alice.h, json={"password": "WrongPassword1", "confirm": "DELETE"})
    assert bad.status_code == 400

    r = client.request("DELETE", "/api/auth/me", headers=alice.h, json={"password": alice.password, "confirm": "DELETE"})
    assert r.status_code == 204
    assert login(client).status_code == 401
    assert client.get("/api/auth/me", headers=alice.h).status_code == 401

    db.expire_all()
    assert db.scalar(select(User).where(User.email == alice.email)) is None
    assert db.scalars(select(StoredFile).where(StoredFile.owner_id == alice.id)).all() == []
    assert db.scalars(select(Notification).where(Notification.user_id == alice.id)).all() == []
    assert len(list(blob_dir.rglob("*.enc"))) == 1  # only bob's ciphertext is left
    # bob keeps his file; the share to alice is gone
    assert client.get("/api/files", headers=bob.h).json()["total"] == 1
    assert client.get(f"/api/files/{theirs['id']}/shares", headers=bob.h).json() == []
    # the audit trail survives without an identity
    deleted = db.scalars(select(AuditLog).where(AuditLog.action == "ACCOUNT_DELETED")).all()
    assert len(deleted) == 1 and deleted[0].user_id is None
    assert db.scalars(select(AuditLog).where(AuditLog.user_id == alice.id)).all() == []


# ----------------------------------------------------------------------------- forgot / reset password


@pytest.fixture()
def sent_mail(monkeypatch):
    sent: list[tuple[str, str, str]] = []
    monkeypatch.setattr("app.routers.auth.send_email", lambda to, subject, text: sent.append((to, subject, text)))
    return sent


def _token_from(mail) -> str:
    return mail[-1][2].split("token=")[1].split()[0]


def test_forgot_password_gives_the_same_answer_for_unknown_emails(client, alice, sent_mail):
    known = client.post("/api/auth/forgot-password", json={"email": alice.email})
    unknown = client.post("/api/auth/forgot-password", json={"email": "ghost@example.com"})
    assert known.status_code == unknown.status_code == 200 and known.json() == unknown.json()
    assert len(sent_mail) == 1 and sent_mail[0][0] == alice.email
    assert "http://frontend.test/reset-password?token=" in sent_mail[0][2]


def test_reset_password_flow(client, alice, db, sent_mail):
    client.post("/api/auth/forgot-password", json={"email": alice.email})
    token = _token_from(sent_mail)
    stored = db.scalar(select(PasswordResetToken))
    assert stored.token_hash != token and len(stored.token_hash) == 64  # only the hash is stored

    weak = client.post("/api/auth/reset-password", json={"token": token, "new_password": "short"})
    assert weak.status_code == 422 and weak.json()["detail"][0]["loc"][-1] == "new_password"
    r = client.post("/api/auth/reset-password", json={"token": token, "new_password": "ResetPassw0rd!"})
    assert r.status_code == 200
    assert login(client, password="ResetPassw0rd!").status_code == 200
    assert client.get("/api/auth/me", headers=alice.h).status_code == 401  # old sessions are gone
    again = client.post("/api/auth/reset-password", json={"token": token, "new_password": "AnotherPassw0rd!"})
    assert again.status_code == 400  # single use


def test_reset_password_rejects_unknown_and_expired_tokens(client, alice, db, sent_mail):
    assert client.post("/api/auth/reset-password", json={"token": "x" * 40, "new_password": "ResetPassw0rd!"}).status_code == 400
    client.post("/api/auth/forgot-password", json={"email": alice.email})
    db.execute(update(PasswordResetToken).values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
    db.commit()
    r = client.post("/api/auth/reset-password", json={"token": _token_from(sent_mail), "new_password": "ResetPassw0rd!"})
    assert r.status_code == 400 and "invalid or has expired" in r.json()["detail"]


def test_reset_password_clears_a_lockout(client, alice, sent_mail):
    for _ in range(5):
        login(client, password="WrongPassword1")
    assert login(client).status_code == 423
    client.post("/api/auth/forgot-password", json={"email": alice.email})
    client.post("/api/auth/reset-password", json={"token": _token_from(sent_mail), "new_password": "ResetPassw0rd!"})
    assert login(client, password="ResetPassw0rd!").status_code == 200


# ----------------------------------------------------------------------------- rate limits


def test_login_is_rate_limited_per_ip(client, alice, monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    get_settings.cache_clear()
    ratelimit.reset_all()
    codes = [login(client, email="ghost@example.com").status_code for _ in range(12)]
    assert codes[:10] == [401] * 10 and codes[10:] == [429, 429]
    r = login(client, email="ghost@example.com")
    assert r.status_code == 429 and int(r.headers["retry-after"]) > 0


def test_registration_is_rate_limited(client, monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    get_settings.cache_clear()
    ratelimit.reset_all()
    codes = [register(client, email=f"user{i}@example.com").status_code for i in range(7)]
    assert codes == [201] * 5 + [429] * 2
