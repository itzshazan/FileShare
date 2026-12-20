"""Sharing: permissions, expiry, revocation, recipient removal, notifications."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select, update

from app.models import Share
from tests.helpers import actions, audit, future, notifications, share, upload


def set_share(db, share_id: int, **values):
    db.execute(update(Share).where(Share.id == share_id).values(**values))
    db.commit()


# ----------------------------------------------------------------------------- creating shares


def test_share_with_download_permission_end_to_end(client, alice, bob):
    f = upload(client, alice, "plan.txt", b"the plan").json()
    r = share(client, alice, f["id"], "  BOB@example.com ", "download", future(days=7))
    s = r.json()
    assert s["recipient_email"] == bob.email and s["recipient_name"] == "Bob Builder" and s["permission"] == "download"
    assert s["status"] == "active" and s["revoked"] is False and s["file_name"] == "plan.txt" and s["expires_at"]

    inbox = client.get("/api/files/shared-with-me", headers=bob.h).json()
    assert inbox["total"] == 1
    item = inbox["items"][0]
    assert item["original_name"] == "plan.txt" and item["owner_email"] == alice.email and item["permission"] == "download"
    assert item["share_id"] == s["id"] and item["expires_at"] and item["shared_at"] and item["share_count"] == 0

    assert client.get(f"/api/files/{f['id']}", headers=bob.h).json()["permission"] == "download"
    d = client.get(f"/api/files/{f['id']}/download", headers=bob.h)
    assert d.status_code == 200 and d.content == b"the plan"

    # owner view: share count, avatar preview, notification about the download, audit trail
    mine = client.get("/api/files", headers=alice.h).json()["items"][0]
    assert mine["share_count"] == 1 and mine["shared_with_preview"] == [bob.email]
    note = notifications(client, alice)[0]
    assert note["type"] == "FILE_DOWNLOADED" and "Bob Builder" in note["body"] and note["link"] == f"/app/files/{f['id']}/activity"
    events = audit(client, alice, category="files")
    dl = next(e for e in events if e["action"] == "FILE_DOWNLOAD")
    assert dl["actor_email"] == bob.email and dl["is_me"] is False and dl["details"]["hmac"] == "verified"


def test_recipient_gets_a_share_notification_with_a_working_link(client, alice, bob):
    f = upload(client, alice, "plan.txt").json()
    share(client, alice, f["id"], bob.email, "view")
    n = notifications(client, bob)[0]
    assert n["type"] == "SHARE_RECEIVED" and "Alice Example shared plan.txt with you" == n["title"]
    assert "View only" in n["body"] and n["link"] == f"/app/files/{f['id']}/overview" and n["read"] is False
    assert client.get(n["link"].replace("/app/files/", "/api/files/").replace("/overview", ""), headers=bob.h).status_code == 200


def test_sharing_again_updates_the_single_share_instead_of_duplicating(client, alice, bob, db):
    f = upload(client, alice).json()
    first = share(client, alice, f["id"], bob.email, "view").json()
    second = share(client, alice, f["id"], bob.email, "download", future(days=1)).json()
    assert first["id"] == second["id"] and second["permission"] == "download"
    assert len(db.scalars(select(Share)).all()) == 1
    assert len(client.get(f"/api/files/{f['id']}/shares", headers=alice.h).json()) == 1


@pytest.mark.parametrize(
    "body, status, field",
    [
        ({"recipient_email": "ghost@example.com", "permission": "view"}, 404, None),
        ({"recipient_email": "alice@example.com", "permission": "view"}, 400, None),  # yourself
        ({"recipient_email": "bob@example.com", "permission": "edit"}, 422, "permission"),
        ({"recipient_email": "nonsense", "permission": "view"}, 422, "recipient_email"),
        ({"recipient_email": "bob@example.com", "permission": "view", "expires_at": "2001-01-01T00:00:00Z"}, 422, "expires_at"),
        ({"recipient_email": "bob@example.com"}, 422, "permission"),
    ],
)
def test_share_validation(client, alice, bob, body, status, field):
    f = upload(client, alice).json()
    r = client.post(f"/api/files/{f['id']}/shares", headers=alice.h, json=body)
    assert r.status_code == status, r.text
    if field:
        assert r.json()["detail"][0]["loc"][-1] == field
    if status == 404:
        assert r.json()["detail"] == "No registered user with that email"


# ----------------------------------------------------------------------------- permissions


def test_view_only_recipients_cannot_download_or_manage(client, alice, bob):
    f = upload(client, alice, "plan.txt").json()
    share(client, alice, f["id"], bob.email, "view")

    assert client.get(f"/api/files/{f['id']}", headers=bob.h).json()["permission"] == "view"
    d = client.get(f"/api/files/{f['id']}/download", headers=bob.h)
    assert d.status_code == 403 and "view-only" in d.json()["detail"]
    for method, path in [
        ("GET", "/crypto-info"), ("GET", "/activity"), ("GET", "/shares"), ("POST", "/shares"), ("PATCH", ""), ("DELETE", ""),
    ]:
        r = client.request(method, f"/api/files/{f['id']}{path}", headers=bob.h, json={"original_name": "x.txt", "recipient_email": "alice@example.com", "permission": "view"} if method in ("PATCH", "POST") else None)
        assert r.status_code == 403, (method, path, r.status_code)
    assert client.get(f"/api/files/{f['id']}", headers=alice.h).status_code == 200  # the file is intact

    denied = [e for e in audit(client, alice, category="alerts") if e["action"] == "ACCESS_DENIED"]
    assert len(denied) == 7 and denied[0]["actor_email"] == bob.email
    assert any(e["details"]["reason"] == "View-only permission" for e in denied)


def test_view_only_recipients_can_open_the_protected_viewer(client, alice, bob):
    png = b"\x89PNG\r\n\x1a\n" + b"pixels" * 50
    f = upload(client, alice, "photo.png", png).json()
    share(client, alice, f["id"], bob.email, "view")

    r = client.get(f"/api/files/{f['id']}/view", headers=bob.h)
    assert r.status_code == 200 and r.content == png
    assert r.headers["content-type"] == "image/png" and r.headers["content-disposition"] == "inline"
    assert "no-store" in r.headers["cache-control"] and "sandbox" in r.headers["content-security-policy"]
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 403  # still no copy to keep

    viewed = next(e for e in audit(client, alice, category="files") if e["action"] == "FILE_VIEW")
    assert viewed["actor_email"] == bob.email and viewed["details"]["hmac"] == "verified" and viewed["file_name"] == "photo.png"
    assert not any(n["type"] == "FILE_DOWNLOADED" for n in notifications(client, alice))


def test_the_viewer_serves_only_previewable_types(client, alice, bob):
    doc = upload(client, alice, "report.docx", b"PK\x03\x04 not really a document").json()
    txt = upload(client, alice, "notes.txt", "plain words · ünïcode".encode()).json()
    share(client, alice, doc["id"], bob.email, "view")
    share(client, alice, txt["id"], bob.email, "view")

    r = client.get(f"/api/files/{doc['id']}/view", headers=bob.h)
    assert r.status_code == 415 and "can’t be previewed" in r.json()["detail"]
    t = client.get(f"/api/files/{txt['id']}/view", headers=bob.h)
    assert t.status_code == 200 and t.text == "plain words · ünïcode" and t.headers["content-type"] == "text/plain; charset=utf-8"
    assert client.get(f"/api/files/{txt['id']}/view", headers=alice.h).status_code == 200  # owners can use it too
    assert "FILE_VIEW" not in [e["action"] for e in audit(client, alice, category="files") if e["file_name"] == "report.docx"]


def test_the_viewer_follows_share_access(client, alice, bob, carol, db):
    f = upload(client, alice, "notes.txt", b"words").json()
    s = share(client, alice, f["id"], bob.email, "view").json()
    assert client.get(f"/api/files/{f['id']}/view").status_code == 401
    assert client.get(f"/api/files/{f['id']}/view", headers=carol.h).status_code == 404  # never shared with her
    set_share(db, s["id"], expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    assert client.get(f"/api/files/{f['id']}/view", headers=bob.h).status_code == 403  # expired
    set_share(db, s["id"], expires_at=None)
    assert client.get(f"/api/files/{f['id']}/view", headers=bob.h).status_code == 200
    client.delete(f"/api/shares/{s['id']}", headers=alice.h)
    assert client.get(f"/api/files/{f['id']}/view", headers=bob.h).status_code == 404  # revoked


def test_recipients_cannot_reshare(client, alice, bob, carol):
    f = upload(client, alice).json()
    share(client, alice, f["id"], bob.email, "download")
    r = client.post(f"/api/files/{f['id']}/shares", headers=bob.h, json={"recipient_email": carol.email, "permission": "view"})
    assert r.status_code == 403
    assert client.get(f"/api/files/{f['id']}", headers=carol.h).status_code == 404


def test_shares_to_other_people_are_independent(client, alice, bob, carol):
    f = upload(client, alice).json()
    share(client, alice, f["id"], bob.email, "download")
    assert client.get(f"/api/files/{f['id']}/download", headers=carol.h).status_code == 404
    assert client.get("/api/files/shared-with-me", headers=carol.h).json()["total"] == 0


# ----------------------------------------------------------------------------- expiry


def test_expired_shares_stop_working_and_can_be_reactivated(client, alice, bob, db):
    f = upload(client, alice, "plan.txt", b"x").json()
    s = share(client, alice, f["id"], bob.email, "download", future(hours=1)).json()
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 200

    set_share(db, s["id"], expires_at=datetime.now(timezone.utc) - timedelta(minutes=1))
    r = client.get(f"/api/files/{f['id']}", headers=bob.h)
    assert r.status_code == 403 and r.json()["detail"].startswith("Your access to this file expired on ")
    assert "Ask the owner to share it again." in r.json()["detail"]
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 403
    assert client.get("/api/files/shared-with-me", headers=bob.h).json()["total"] == 0
    assert "ACCESS_EXPIRED" in actions(client, alice, category="alerts")  # the owner is told about the late attempt

    row = client.get("/api/shares/outgoing", headers=alice.h).json()["items"][0]
    assert row["status"] == "expired" and row["revoked"] is False
    assert client.get("/api/files", headers=alice.h).json()["items"][0]["share_count"] == 0

    again = client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"expires_at": future(days=3).isoformat(), "revoked": False})
    assert again.status_code == 200 and again.json()["status"] == "active"
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 200


def test_expiry_can_be_removed_with_null(client, alice, bob):
    f = upload(client, alice).json()
    s = share(client, alice, f["id"], bob.email, "view", future(hours=2)).json()
    r = client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"expires_at": None})
    assert r.status_code == 200 and r.json()["expires_at"] is None
    r = client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"permission": "download"})  # omitted expires_at is left alone
    assert r.json()["expires_at"] is None and r.json()["permission"] == "download"


# ----------------------------------------------------------------------------- revoke, undo, remove


def test_revoking_blocks_access_immediately_and_undo_restores_it(client, alice, bob):
    f = upload(client, alice, "plan.txt", b"x").json()
    s = share(client, alice, f["id"], bob.email, "download").json()

    assert client.delete(f"/api/shares/{s['id']}", headers=alice.h).status_code == 204
    assert client.get(f"/api/files/{f['id']}", headers=bob.h).status_code == 404
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 404
    assert client.get("/api/files/shared-with-me", headers=bob.h).json()["total"] == 0
    revoked = client.get("/api/shares/outgoing", headers=alice.h, params={"status": "revoked"}).json()
    assert revoked["total"] == 1 and revoked["items"][0]["status"] == "revoked"
    assert "SHARE_REVOKE" in actions(client, alice, category="files")
    assert notifications(client, bob)[0]["type"] == "SHARE_REVOKED" and notifications(client, bob)[0]["link"] == "/app/files/shared-with-me"
    assert "ACCESS_DENIED" in actions(client, alice, category="alerts")  # Bob's attempt after the revocation

    undo = client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"revoked": False})  # the toast's Undo button
    assert undo.status_code == 200 and undo.json()["status"] == "active"
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 200


def test_patch_revoked_true_behaves_like_a_revoke(client, alice, bob):
    f = upload(client, alice).json()
    s = share(client, alice, f["id"], bob.email).json()
    r = client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"revoked": True})
    assert r.json()["status"] == "revoked"
    assert "SHARE_REVOKE" in actions(client, alice, category="files")


def test_resharing_reactivates_a_revoked_share(client, alice, bob):
    f = upload(client, alice).json()
    s = share(client, alice, f["id"], bob.email, "view").json()
    client.delete(f"/api/shares/{s['id']}", headers=alice.h)
    again = share(client, alice, f["id"], bob.email, "download").json()
    assert again["id"] == s["id"] and again["status"] == "active" and again["permission"] == "download"
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 200


def test_recipient_can_remove_a_file_from_their_own_list(client, alice, bob, carol, db):
    f = upload(client, alice, "plan.txt").json()
    s = share(client, alice, f["id"], bob.email).json()
    assert client.delete(f"/api/shares/{s['id']}", headers=carol.h).status_code == 404  # a third party cannot touch it

    assert client.delete(f"/api/shares/{s['id']}", headers=bob.h).status_code == 204
    assert client.get("/api/files/shared-with-me", headers=bob.h).json()["total"] == 0
    assert client.get(f"/api/files/{f['id']}", headers=bob.h).status_code == 404
    assert db.scalars(select(Share)).all() == []
    assert client.get("/api/shares/outgoing", headers=alice.h).json()["total"] == 0
    removed = [e for e in audit(client, alice, category="files") if e["action"] == "SHARE_REMOVED_BY_RECIPIENT"]
    assert removed and removed[0]["actor_email"] == bob.email
    assert client.delete(f"/api/shares/{s['id']}", headers=bob.h).status_code == 404  # already gone


def test_only_the_owner_can_edit_a_share(client, alice, bob, carol):
    f = upload(client, alice).json()
    s = share(client, alice, f["id"], bob.email, "view").json()
    for who in (bob, carol):
        assert client.patch(f"/api/shares/{s['id']}", headers=who.h, json={"permission": "download"}).status_code == 404
    assert client.patch("/api/shares/99999", headers=alice.h, json={"permission": "download"}).status_code == 404
    ok = client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"permission": "download"})
    assert ok.status_code == 200
    n = notifications(client, bob)[0]
    assert n["type"] == "SHARE_UPDATED" and "Can download" in n["body"]
    assert client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"expires_at": "2001-01-01T00:00:00Z"}).status_code == 422


# ----------------------------------------------------------------------------- listings


def test_outgoing_filters_pagination_and_deleted_files(client, alice, bob, carol, db):
    ids = [upload(client, alice, f"f{i}.txt").json()["id"] for i in range(3)]
    active = share(client, alice, ids[0], bob.email).json()
    expired = share(client, alice, ids[1], bob.email, "view", future(days=1)).json()
    revoked = share(client, alice, ids[2], carol.email).json()
    set_share(db, expired["id"], expires_at=datetime.now(timezone.utc) - timedelta(minutes=5))
    client.delete(f"/api/shares/{revoked['id']}", headers=alice.h)

    def ids_for(**p):
        r = client.get("/api/shares/outgoing", headers=alice.h, params=p)
        assert r.status_code == 200, r.text
        return [s["id"] for s in r.json()["items"]]

    assert ids_for() == [revoked["id"], expired["id"], active["id"]]  # newest first
    assert ids_for(status="") == ids_for()  # the UI's "All" chip sends an empty status
    assert ids_for(status="active") == [active["id"]]
    assert ids_for(status="expired") == [expired["id"]]
    assert ids_for(status="revoked") == [revoked["id"]]
    assert client.get("/api/shares/outgoing", headers=alice.h, params={"status": "weird"}).status_code == 422
    page = client.get("/api/shares/outgoing", headers=alice.h, params={"page_size": 2, "page": 2}).json()
    assert page["total"] == 3 and len(page["items"]) == 1

    client.delete(f"/api/files/{ids[0]}", headers=alice.h)  # shares of deleted files disappear
    assert active["id"] not in ids_for()
    assert client.get("/api/shares/outgoing", headers=bob.h).json()["total"] == 0  # recipients do not see them as "outgoing"


def test_shared_with_me_search_and_pagination(client, alice, bob):
    for name in ("budget.csv", "notes.txt", "photo.png"):
        f = upload(client, alice, name).json()
        share(client, alice, f["id"], bob.email)
    r = client.get("/api/files/shared-with-me", headers=bob.h, params={"q": "NOTES"}).json()
    assert [i["original_name"] for i in r["items"]] == ["notes.txt"]
    page = client.get("/api/files/shared-with-me", headers=bob.h, params={"page_size": 2}).json()
    assert page["total"] == 3 and len(page["items"]) == 2
    assert [i["original_name"] for i in page["items"]] == ["photo.png", "notes.txt"]  # most recently shared first


# ----------------------------------------------------------------------------- notification preferences


def test_notification_preferences_are_respected(client, alice, bob):
    client.patch("/api/auth/me", headers=bob.h, json={"preferences": {"notify_share_received": False}})
    client.patch("/api/auth/me", headers=alice.h, json={"preferences": {"notify_downloads": False}})
    f = upload(client, alice).json()
    s = share(client, alice, f["id"], bob.email).json()
    client.get(f"/api/files/{f['id']}/download", headers=bob.h)
    client.patch(f"/api/shares/{s['id']}", headers=alice.h, json={"permission": "view"})
    client.delete(f"/api/shares/{s['id']}", headers=alice.h)
    assert notifications(client, bob) == []  # share received / updated / revoked all switched off
    assert notifications(client, alice) == []  # download notifications switched off


def test_share_ids_that_do_not_exist_or_are_malformed(client, alice):
    assert client.delete("/api/shares/12345", headers=alice.h).status_code == 404
    assert client.patch("/api/shares/abc", headers=alice.h, json={}).status_code == 422
    assert client.get(f"/api/files/{uuid.uuid4()}/shares", headers=alice.h).status_code == 404
