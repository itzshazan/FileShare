"""Activity log and in-app notifications."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.models import AuditLog
from tests.conftest import DEFAULT_PASSWORD
from tests.helpers import actions, audit, notifications, share, upload

CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"


def backdate(db, action: str, days: float):
    db.execute(update(AuditLog).where(AuditLog.action == action).values(created_at=datetime.now(timezone.utc) - timedelta(days=days)))
    db.commit()


# ----------------------------------------------------------------------------- activity log


def test_categories_partition_events_as_specified(client, alice):
    client.post("/api/auth/login", json={"email": alice.email, "password": "WrongPassword1"})
    f = upload(client, alice).json()
    client.get(f"/api/files/{f['id']}/download", headers=alice.h)

    assert set(actions(client, alice, category="sign-ins")) == {"LOGIN_SUCCESS", "LOGIN_FAILED"}
    assert set(actions(client, alice, category="files")) == {"FILE_UPLOAD", "FILE_DOWNLOAD"}
    assert set(actions(client, alice, category="alerts")) == {"LOGIN_FAILED"}
    assert set(actions(client, alice, category="all")) == {"LOGIN_SUCCESS", "LOGIN_FAILED", "FILE_UPLOAD", "FILE_DOWNLOAD"}
    assert set(actions(client, alice)) == set(actions(client, alice, category="all"))  # "all" is the default
    assert actions(client, alice, type="FILE_UPLOAD") == ["FILE_UPLOAD"]
    assert actions(client, alice, category="files", type="LOGIN_FAILED") == []  # filters combine


def test_events_are_newest_first_and_paginate(client, alice):
    for i in range(6):
        upload(client, alice, f"f{i}.txt")
    r = client.get("/api/audit", headers=alice.h, params={"range": "all", "category": "files", "page_size": 4}).json()
    assert r["total"] == 6 and len(r["items"]) == 4
    assert [e["file_name"] for e in r["items"]] == ["f5.txt", "f4.txt", "f3.txt", "f2.txt"]
    page2 = client.get("/api/audit", headers=alice.h, params={"range": "all", "category": "files", "page_size": 4, "page": 2}).json()
    assert [e["file_name"] for e in page2["items"]] == ["f1.txt", "f0.txt"]


def test_date_ranges(client, alice, db):
    upload(client, alice, "old.txt")
    client.post("/api/auth/login", json={"email": alice.email, "password": "WrongPassword1"})
    backdate(db, "FILE_UPLOAD", 40)
    backdate(db, "LOGIN_FAILED", 3)
    total = lambda rng: len(audit(client, alice, range=rng))  # noqa: E731
    # login (just now), failed login (3 days ago), upload (40 days ago)
    assert total("today") == 1 and total("7d") == 2 and total("30d") == 2 and total("all") == 3
    assert len(client.get("/api/audit", headers=alice.h).json()["items"]) == 2  # default range is 7 days


@pytest.mark.parametrize("params", [{"category": "bogus"}, {"range": "yesterday"}, {"page": 0}, {"page_size": 0}])
def test_audit_rejects_bad_parameters(client, alice, params):
    assert client.get("/api/audit", headers=alice.h, params=params).status_code == 422


def test_visibility_own_events_plus_events_on_own_files(client, alice, bob, carol):
    f = upload(client, alice, "plan.txt").json()
    client.get(f"/api/files/{f['id']}", headers=bob.h)  # Bob is denied -> an ACCESS_DENIED event on Alice's file

    alice_view = audit(client, alice, category="alerts")
    assert [(e["action"], e["actor_email"], e["is_me"]) for e in alice_view] == [("ACCESS_DENIED", bob.email, False)]
    bob_view = audit(client, bob, category="alerts")
    assert [(e["action"], e["is_me"]) for e in bob_view] == [("ACCESS_DENIED", True)]
    assert audit(client, carol, category="alerts") == []
    assert not any(e["action"] == "FILE_UPLOAD" for e in audit(client, bob))  # Bob never sees Alice's own activity
    assert not any(e["action"] == "LOGIN_SUCCESS" and e["actor_email"] == alice.email for e in audit(client, bob))


def test_device_and_ip_are_recorded(client, alice):
    client.post("/api/auth/login", json={"email": alice.email, "password": DEFAULT_PASSWORD}, headers={"User-Agent": CHROME_WINDOWS})
    event = audit(client, alice, category="sign-ins")[0]
    assert event["device"] == "Chrome on Windows" and event["user_agent"] == CHROME_WINDOWS and event["ip"] == "testclient"


def test_forwarded_ip_is_only_trusted_behind_a_proxy(client, alice, monkeypatch):
    from app.config import get_settings

    h = {"X-Forwarded-For": "203.0.113.7, 10.0.0.1"}
    client.post("/api/auth/login", json={"email": alice.email, "password": DEFAULT_PASSWORD}, headers=h)
    assert audit(client, alice, category="sign-ins")[0]["ip"] == "testclient"  # ignored by default (could be spoofed)
    monkeypatch.setenv("TRUST_PROXY_HEADERS", "true")
    get_settings.cache_clear()
    client.post("/api/auth/login", json={"email": alice.email, "password": DEFAULT_PASSWORD}, headers=h)
    assert audit(client, alice, category="sign-ins")[0]["ip"] == "203.0.113.7"


def test_events_of_deleted_files_and_users_stay_readable(client, alice, bob, db):
    f = upload(client, alice, "doomed.txt").json()
    share(client, alice, f["id"], bob.email)
    client.get(f"/api/files/{f['id']}/download", headers=bob.h)
    client.delete(f"/api/files/{f['id']}", headers=alice.h)
    events = audit(client, alice, category="files")
    assert {e["action"] for e in events} == {"FILE_UPLOAD", "FILE_SHARE", "FILE_DOWNLOAD", "FILE_DELETE"}
    assert all(e["file_id"] is None and e["file_name"] == "doomed.txt" for e in events)  # no dead link, name kept
    client.request("DELETE", "/api/auth/me", headers=bob.h, json={"password": bob.password, "confirm": "DELETE"})
    download = next(e for e in audit(client, alice, category="files") if e["action"] == "FILE_DOWNLOAD")
    assert download["actor_email"] is None  # anonymised


def test_audit_requires_authentication(client):
    assert client.get("/api/audit").status_code == 401


# ----------------------------------------------------------------------------- notifications


def _make_notifications(client, alice, bob, n=3):
    ids = []
    for i in range(n):
        f = upload(client, alice, f"f{i}.txt").json()
        share(client, alice, f["id"], bob.email)
        ids.append(f["id"])
    return ids


def test_listing_filtering_and_counting(client, alice, bob):
    _make_notifications(client, alice, bob)
    items = notifications(client, bob)
    assert len(items) == 3 and [i["title"] for i in items][0].endswith("shared f2.txt with you")  # newest first
    assert all(set(i) == {"id", "type", "title", "body", "link", "read", "created_at"} for i in items)
    assert client.get("/api/notifications/unread-count", headers=bob.h).json() == {"count": 3}
    assert client.get("/api/notifications/unread-count", headers=alice.h).json() == {"count": 0}

    client.post(f"/api/notifications/{items[0]['id']}/read", headers=bob.h)
    assert client.get("/api/notifications/unread-count", headers=bob.h).json() == {"count": 2}
    assert len(notifications(client, bob, unread="true")) == 2 and len(notifications(client, bob)) == 3
    assert next(i for i in notifications(client, bob) if i["id"] == items[0]["id"])["read"] is True

    client.post(f"/api/notifications/{items[0]['id']}/unread", headers=bob.h)
    assert client.get("/api/notifications/unread-count", headers=bob.h).json() == {"count": 3}


def test_mark_all_read_limit_and_pagination(client, alice, bob):
    _make_notifications(client, alice, bob, 5)
    assert len(notifications(client, bob, limit=2)) == 2  # the bell dropdown asks for 5, the page for 20
    page = client.get("/api/notifications", headers=bob.h, params={"limit": 2, "page": 3}).json()
    assert page["total"] == 5 and len(page["items"]) == 1
    assert client.post("/api/notifications/read-all", headers=bob.h).status_code == 204
    assert client.get("/api/notifications/unread-count", headers=bob.h).json() == {"count": 0}
    assert notifications(client, bob, unread="true") == [] and len(notifications(client, bob)) == 5


def test_notifications_are_private(client, alice, bob, carol):
    _make_notifications(client, alice, bob, 1)
    nid = notifications(client, bob)[0]["id"]
    for path in (f"/api/notifications/{nid}/read", f"/api/notifications/{nid}/unread"):
        assert client.post(path, headers=carol.h).status_code == 404
    assert notifications(client, carol) == [] and client.post("/api/notifications/999999/read", headers=bob.h).status_code == 404
    assert client.get("/api/notifications").status_code == 401
