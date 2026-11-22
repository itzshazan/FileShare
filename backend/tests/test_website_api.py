"""Endpoints that exist for the website itself: dashboard summary, contact form, misc behaviour."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select, update

from app.models import ContactMessage, Share
from tests.conftest import DEFAULT_PASSWORD
from tests.helpers import future, share, upload


# ----------------------------------------------------------------------------- dashboard


def test_dashboard_for_a_brand_new_account(client, alice):
    d = client.get("/api/dashboard/summary", headers=alice.h).json()
    assert d["user"] == {"full_name": "Alice Example", "last_login_at": None, "last_login_ip": None}
    assert d["stats"] == {
        "my_files": 0, "storage_used_bytes": 0, "storage_quota_bytes": 3 * 1024 * 1024,
        "shared_by_me_active": 0, "shared_with_me_active": 0, "unread_notifications": 0,
    }
    assert d["recent_files"] == [] and d["recent_shared_with_me"] == []
    assert d["alerts_7d"] == {"LOGIN_FAILED": 0, "ACCESS_DENIED": 0, "ACCESS_EXPIRED": 0, "INTEGRITY_FAILURE": 0}
    assert d["alerts_24h"] == 0 and d["password_changed_at"]


def test_dashboard_numbers_add_up(client, alice, bob, db):
    own = [upload(client, alice, f"mine{i}.txt", b"x" * 100 * (i + 1)).json() for i in range(7)]
    theirs = [upload(client, bob, f"bobs{i}.txt", b"y" * 10).json() for i in range(7)]
    for f in own[:3]:
        share(client, alice, f["id"], bob.email)
    expiring = share(client, alice, own[3]["id"], bob.email, "view", future(days=1)).json()
    for f in theirs[:6]:
        share(client, bob, f["id"], alice.email)
    db.execute(update(Share).where(Share.id == expiring["id"]).values(expires_at=datetime.now(timezone.utc) - timedelta(hours=1)))
    db.commit()

    d = client.get("/api/dashboard/summary", headers=alice.h).json()
    assert d["stats"]["my_files"] == 7 and d["stats"]["storage_used_bytes"] == sum(100 * (i + 1) for i in range(7))
    assert d["stats"]["shared_by_me_active"] == 3  # the expired one is not "active"
    assert d["stats"]["shared_with_me_active"] == 6
    assert d["stats"]["unread_notifications"] == 6
    assert [f["original_name"] for f in d["recent_files"]] == ["mine6.txt", "mine5.txt", "mine4.txt", "mine3.txt", "mine2.txt"]  # newest 5
    assert len(d["recent_shared_with_me"]) == 5 and d["recent_shared_with_me"][0]["owner_email"] == bob.email
    assert d["recent_files"][-1]["share_count"] == 1 and d["recent_files"][-1]["shared_with_preview"] == [bob.email]
    assert d["recent_shared_with_me"][0]["permission"] == "download" and d["recent_shared_with_me"][0]["share_id"]


def test_dashboard_alert_counters_and_the_last_login_header(client, signup, bob, db):
    alice = signup("alice@example.com", "Alice Example")
    f = upload(client, alice, "x.txt", b"x").json()
    client.get(f"/api/files/{f['id']}", headers=bob.h)  # denied
    client.get(f"/api/files/{f['id']}/download", headers=bob.h)  # denied
    for _ in range(2):
        client.post("/api/auth/login", json={"email": alice.email, "password": "WrongPassword1"})
    s = share(client, alice, f["id"], bob.email, "download", future(hours=1)).json()
    db.execute(update(Share).where(Share.id == s["id"]).values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
    db.commit()
    client.get(f"/api/files/{f['id']}", headers=bob.h)  # expired attempt

    d = client.get("/api/dashboard/summary", headers=alice.h).json()
    assert d["alerts_7d"] == {"LOGIN_FAILED": 2, "ACCESS_DENIED": 2, "ACCESS_EXPIRED": 1, "INTEGRITY_FAILURE": 0}
    assert d["alerts_24h"] == 5
    # the next sign-in makes the earlier one the "last login"
    second = client.post("/api/auth/login", json={"email": alice.email, "password": DEFAULT_PASSWORD}).json()["access_token"]
    d = client.get("/api/dashboard/summary", headers={"Authorization": f"Bearer {second}"}).json()
    assert d["user"]["last_login_at"] and d["user"]["last_login_ip"] == "testclient"


def test_dashboard_ignores_deleted_files(client, alice, bob):
    f = upload(client, alice, "x.txt", b"x" * 10).json()
    share(client, alice, f["id"], bob.email)
    client.delete(f"/api/files/{f['id']}", headers=alice.h)
    a = client.get("/api/dashboard/summary", headers=alice.h).json()
    b = client.get("/api/dashboard/summary", headers=bob.h).json()
    assert a["stats"]["my_files"] == 0 and a["stats"]["storage_used_bytes"] == 0 and a["stats"]["shared_by_me_active"] == 0
    assert b["stats"]["shared_with_me_active"] == 0 and b["recent_shared_with_me"] == []


def test_dashboard_requires_authentication(client):
    assert client.get("/api/dashboard/summary").status_code == 401


# ----------------------------------------------------------------------------- contact form

VALID = {"name": "Priya Sharma", "email": "priya@example.com", "subject": "Bug report", "message": "The upload button does nothing on my phone.", "website": ""}


def test_contact_message_is_stored(client, db):
    r = client.post("/api/contact", json=VALID)
    assert r.status_code == 201 and r.json() == {"detail": "Message received"}
    (m,) = db.scalars(select(ContactMessage)).all()
    assert (m.name, m.email, m.subject, m.handled) == ("Priya Sharma", "priya@example.com", "Bug report", False)
    assert m.ip_address == "testclient" and m.message == VALID["message"]


@pytest.mark.parametrize(
    "override, field",
    [
        ({"message": "too short"}, "message"),
        ({"message": "x" * 2001}, "message"),
        ({"message": "   " + "x" * 10 + "   "}, "message"),
        ({"subject": "Spam"}, "subject"),
        ({"email": "nope"}, "email"),
        ({"name": ""}, "name"),
    ],
)
def test_contact_validation(client, db, override, field):
    r = client.post("/api/contact", json={**VALID, **override})
    assert r.status_code == 422 and r.json()["detail"][0]["loc"][-1] == field
    assert db.scalars(select(ContactMessage)).all() == []


def test_contact_honeypot_pretends_success_but_stores_nothing(client, db):
    r = client.post("/api/contact", json={**VALID, "website": "http://spam.example"})
    assert r.status_code == 201 and r.json() == {"detail": "Message received"}
    assert db.scalars(select(ContactMessage)).all() == []


def test_contact_is_limited_to_five_per_ip_per_hour(client, db):
    codes = [client.post("/api/contact", json=VALID).status_code for _ in range(7)]
    assert codes == [201] * 5 + [429] * 2
    r = client.post("/api/contact", json=VALID)
    assert r.headers["retry-after"] == "3600" and "Too many messages" in r.json()["detail"]
    assert len(db.scalars(select(ContactMessage)).all()) == 5
    # messages older than an hour stop counting
    db.execute(update(ContactMessage).values(created_at=datetime.now(timezone.utc) - timedelta(hours=2)))
    db.commit()
    assert client.post("/api/contact", json=VALID).status_code == 201


def test_contact_needs_no_login(client):
    assert client.post("/api/contact", json=VALID).status_code == 201


# ----------------------------------------------------------------------------- misc API behaviour


def test_cors_allows_the_frontend_origin_only(client):
    ok = client.options("/api/auth/login", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"})
    assert ok.status_code == 200 and ok.headers["access-control-allow-origin"] == "http://localhost:5173"
    bad = client.options("/api/auth/login", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


def test_security_headers_and_no_store(client, alice):
    r = client.get("/api/auth/me", headers=alice.h)
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["cache-control"] == "no-store"
    assert r.headers["x-frame-options"] == "DENY" and r.headers["referrer-policy"] == "no-referrer"


def test_unknown_routes_and_invalid_json(client, alice):
    assert client.get("/api/nope").status_code == 404
    r = client.post("/api/auth/login", content=b"{not json", headers={"Content-Type": "application/json"})
    assert r.status_code == 422 and isinstance(r.json()["detail"], list)


def test_validation_errors_never_echo_submitted_secrets(client):
    r = client.post("/api/auth/register", json={"email": "x@example.com", "full_name": "X Y", "password": "short-secret"})
    assert "short-secret" not in r.text


def test_openapi_docs_are_served_outside_production(client):
    assert client.get("/api/docs").status_code == 200
    spec = client.get("/api/openapi.json").json()
    assert {"/api/auth/login", "/api/files", "/api/files/{file_id}/download", "/api/shares/outgoing", "/api/dashboard/summary"} <= set(spec["paths"])
