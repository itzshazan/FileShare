"""Upload, download, listing, rename, delete, encryption details and tamper detection."""
from __future__ import annotations

import hashlib
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.config import get_settings
from app.core import storage
from app.core.storage_base import StorageError
from app.models import StoredFile
from tests.helpers import actions, audit, notifications, share, upload


def blobs(blob_dir):
    return sorted(blob_dir.rglob("*.enc"))


def row(db, file_id: str) -> StoredFile:
    db.expire_all()
    return db.scalar(select(StoredFile).where(StoredFile.id == uuid.UUID(file_id)))


# ----------------------------------------------------------------------------- upload & download


def test_upload_then_download_returns_the_exact_bytes(client, alice):
    data = os.urandom(50_000)
    r = upload(client, alice, "report final.pdf", data)
    f = r.json()
    assert f["original_name"] == "report final.pdf" and f["size_bytes"] == 50_000
    assert f["permission"] == "owner" and f["owner_email"] == alice.email and f["share_count"] == 0
    assert f["sha256"] == hashlib.sha256(data).hexdigest() and f["content_type"] == "application/pdf"

    d = client.get(f"/api/files/{f['id']}/download", headers=alice.h)
    assert d.status_code == 200 and d.content == data
    assert d.headers["content-type"].startswith("application/pdf")
    assert d.headers["content-disposition"].startswith('attachment; filename="report final.pdf"')
    assert d.headers["x-content-type-options"] == "nosniff" and d.headers["cache-control"] == "no-store"


def test_only_ciphertext_is_stored_and_keys_are_wrapped(client, alice, db, blob_dir):
    secret = b"TOP-SECRET-MARKER-" * 500
    f = upload(client, alice, "secret.txt", secret).json()

    (path,) = blobs(blob_dir)
    stored = path.read_bytes()
    assert b"TOP-SECRET-MARKER" not in stored and secret not in stored
    assert len(stored) == (len(secret) // 8 + 1) * 8  # DES blocks + PKCS#7 padding

    rec = row(db, f["id"])
    assert rec.cipher_suite == "DES-CBC-HMAC-SHA256" and rec.kek_id == "kek-test"
    assert len(rec.iv) == 8 and len(rec.hmac_tag) == 32 and len(rec.wrapped_key) == 256
    assert rec.storage_path.startswith(f"u{alice.id}/") and rec.storage_path.endswith(".enc")
    assert rec.sha256_fingerprint == hashlib.sha256(secret).hexdigest()
    assert rec.is_deleted is False


def test_identical_files_never_share_keys_iv_or_ciphertext(client, alice, db, blob_dir):
    a = upload(client, alice, "one.txt", b"same content").json()
    b = upload(client, alice, "two.txt", b"same content").json()
    ra, rb = row(db, a["id"]), row(db, b["id"])
    assert ra.iv != rb.iv and ra.wrapped_key != rb.wrapped_key and ra.hmac_tag != rb.hmac_tag
    first, second = blobs(blob_dir)
    assert first.read_bytes() != second.read_bytes()


def test_content_type_comes_from_the_extension_not_the_client(client, alice):
    r = client.post("/api/files", headers=alice.h, files={"file": ("pic.png", b"\x89PNG....", "text/html")})
    assert r.status_code == 201 and r.json()["content_type"] == "image/png"


def test_non_ascii_file_names_survive_and_download_headers_are_valid(client, alice):
    f = upload(client, alice, "résumé 2026.txt", b"cv").json()
    assert f["original_name"] == "résumé 2026.txt"
    d = client.get(f"/api/files/{f['id']}/download", headers=alice.h)
    assert d.status_code == 200
    assert "filename*=UTF-8''r%C3%A9sum%C3%A9%202026.txt" in d.headers["content-disposition"]


@pytest.mark.parametrize(
    "raw, expected",
    [("../../etc/evil.txt", "evil.txt"), ("..\\..\\win\\evil.txt", "evil.txt"), ("a:b*c?.txt", "a_b_c_.txt"), ("lt<gt>|pipe.txt", "lt_gt__pipe.txt"), ("  spaced.txt  ", "spaced.txt")],
)
def test_upload_names_are_sanitised(client, alice, raw, expected):
    assert upload(client, alice, raw, b"x").json()["original_name"] == expected


# ----------------------------------------------------------------------------- upload rejections & limits


def test_disallowed_extension_empty_and_oversized_files_are_rejected_and_logged(client, alice, blob_dir):
    assert upload(client, alice, "run.exe", b"MZ", expect=None).status_code == 415
    assert upload(client, alice, "noextension", b"x", expect=None).status_code == 415
    assert upload(client, alice, "empty.txt", b"", expect=None).status_code == 422
    r = upload(client, alice, "big.zip", b"0" * (1024 * 1024 + 1), expect=None)
    assert r.status_code == 413 and "1 MB" in r.json()["detail"]
    assert upload(client, alice, "exactly.zip", b"0" * (1024 * 1024)).status_code == 201  # the limit itself is allowed
    assert len(blobs(blob_dir)) == 1  # nothing was stored for the rejected ones

    rejected = [e for e in audit(client, alice, category="alerts") if e["action"] == "FILE_UPLOAD_REJECTED"]
    assert len(rejected) == 4 and all(e["success"] is False for e in rejected)
    assert {e["details"]["reason"] for e in rejected} >= {"File type not allowed", "File is empty"}


def test_request_bodies_far_over_the_limit_are_refused_before_reading(client, alice):
    r = client.post("/api/files", headers=alice.h, files={"file": ("huge.zip", b"0" * (3 * 1024 * 1024), "application/zip")})
    assert r.status_code == 413


def test_missing_file_part_is_422(client, alice):
    r = client.post("/api/files", headers=alice.h, data={"x": "y"})
    assert r.status_code == 422 and r.json()["detail"][0]["loc"][-1] == "file"


def test_storage_quota_is_enforced_and_freed_by_deleting(client, alice):
    ids = [upload(client, alice, f"part{i}.zip", b"0" * 1_000_000).json()["id"] for i in range(3)]
    r = upload(client, alice, "over.zip", b"0" * 200_000, expect=None)
    assert r.status_code == 413 and r.json()["detail"] == "Storage quota exceeded"
    assert client.delete(f"/api/files/{ids[0]}", headers=alice.h).status_code == 204
    assert upload(client, alice, "now-fits.zip", b"0" * 200_000).status_code == 201
    stats = client.get("/api/dashboard/summary", headers=alice.h).json()["stats"]
    assert stats["storage_used_bytes"] == 2_200_000 and stats["storage_quota_bytes"] == 3 * 1024 * 1024


def test_uploads_are_rate_limited_per_user(client, alice, bob, monkeypatch):
    from app.core import ratelimit

    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    get_settings.cache_clear()
    ratelimit.reset_all()
    codes = [upload(client, alice, f"f{i}.txt", b"x", expect=None).status_code for i in range(32)]
    assert codes[:30] == [201] * 30 and codes[30:] == [429, 429]
    assert upload(client, bob, "mine.txt", b"x", expect=None).status_code == 201  # other users are unaffected


def test_storage_outage_gives_503_and_leaves_no_row(client, alice, db):
    class Down:
        def describe(self): return "down"
        def write(self, path, data): raise StorageError("down")
        def overwrite(self, path, data): raise StorageError("down")
        def read(self, path): raise StorageError("down")
        def delete(self, path): raise StorageError("down")

    storage.set_storage(Down())
    r = upload(client, alice, "x.txt", b"x", expect=None)
    assert r.status_code == 503
    assert db.scalars(select(StoredFile)).all() == []


def test_failed_database_insert_removes_the_orphan_blob(client, alice, blob_dir, monkeypatch):
    def boom(*_a, **_k):
        raise RuntimeError("database exploded")

    monkeypatch.setattr("app.services.files.log_event", boom)
    quiet = TestClient(client.app, raise_server_exceptions=False)
    r = quiet.post("/api/files", headers=alice.h, files={"file": ("x.txt", b"data", "text/plain")})
    assert r.status_code == 500 and r.json() == {"detail": "Internal server error"}
    assert blobs(blob_dir) == []  # the ciphertext that was already written has been cleaned up


# ----------------------------------------------------------------------------- listing


def test_list_search_filter_sort_and_pagination(client, alice, bob):
    for name, size in [("alpha.pdf", 30), ("Bravo.png", 10), ("charlie.csv", 20), ("delta.zip", 40), ("echo.txt", 50), ("foxtrot.docx", 5)]:
        upload(client, alice, name, b"x" * size)
    upload(client, bob, "bobs-secret.txt", b"bob")

    def names(**params):
        r = client.get("/api/files", headers=alice.h, params=params)
        assert r.status_code == 200, r.text
        return [f["original_name"] for f in r.json()["items"]]

    assert names() == ["foxtrot.docx", "echo.txt", "delta.zip", "charlie.csv", "Bravo.png", "alpha.pdf"]  # newest first; Bob's file never appears
    assert names(sort="created_at", order="asc")[0] == "alpha.pdf"
    assert names(sort="name", order="asc") == ["alpha.pdf", "Bravo.png", "charlie.csv", "delta.zip", "echo.txt", "foxtrot.docx"]  # case-insensitive
    assert names(sort="size", order="desc")[:2] == ["echo.txt", "delta.zip"]
    assert names(q="ALPHA") == ["alpha.pdf"] and names(q="  o  ") == ["foxtrot.docx", "echo.txt", "Bravo.png"]
    assert names(type="pdf") == ["alpha.pdf"] and names(type="images") == ["Bravo.png"]
    assert names(type="spreadsheets") == ["charlie.csv"] and names(type="archives") == ["delta.zip"]
    assert names(type="documents") == ["foxtrot.docx"] and names(type="text") == ["echo.txt"]
    assert names(q="", type="") == names()  # the UI sends empty strings for "no filter"

    page = client.get("/api/files", headers=alice.h, params={"page_size": 4, "page": 2}).json()
    assert page["total"] == 6 and page["page"] == 2 and page["page_size"] == 4 and len(page["items"]) == 2
    assert client.get("/api/files", headers=alice.h, params={"type": "movies"}).status_code == 422
    assert client.get("/api/files", headers=alice.h, params={"sort": "color"}).status_code == 422
    assert client.get("/api/files", headers=alice.h, params={"page": 0}).status_code == 422
    assert client.get("/api/files", headers=alice.h, params={"page_size": 1000}).status_code == 422


def test_search_treats_percent_and_underscore_literally(client, alice):
    for name in ("100%_done.txt", "plain.txt", "a_b.txt", "axb.txt"):
        upload(client, alice, name, b"x")
    found = lambda q: sorted(f["original_name"] for f in client.get("/api/files", headers=alice.h, params={"q": q}).json()["items"])  # noqa: E731
    assert found("%") == ["100%_done.txt"]
    assert found("a_b") == ["a_b.txt"]  # "_" is not a wildcard


def test_listing_requires_authentication(client):
    assert client.get("/api/files").status_code == 401
    assert client.post("/api/files", files={"file": ("a.txt", b"x")}).status_code == 401


# ----------------------------------------------------------------------------- access control


def test_strangers_get_404_and_the_owner_sees_the_probe(client, alice, bob):
    f = upload(client, alice).json()
    for method, path in [
        ("GET", f"/api/files/{f['id']}"), ("GET", f"/api/files/{f['id']}/download"), ("GET", f"/api/files/{f['id']}/view"), ("PATCH", f"/api/files/{f['id']}"),
        ("DELETE", f"/api/files/{f['id']}"), ("GET", f"/api/files/{f['id']}/crypto-info"), ("GET", f"/api/files/{f['id']}/activity"),
        ("GET", f"/api/files/{f['id']}/shares"), ("POST", f"/api/files/{f['id']}/shares"),
    ]:
        r = client.request(method, path, headers=bob.h, json={"original_name": "x.txt", "recipient_email": "a@b.co", "permission": "view"} if method in ("PATCH", "POST") else None)
        assert r.status_code == 404, (method, path, r.status_code)
    denied = [e for e in audit(client, alice, category="alerts") if e["action"] == "ACCESS_DENIED"]
    assert denied and denied[0]["actor_email"] == bob.email and denied[0]["file_name"] == "note.txt"
    assert client.get(f"/api/files/{f['id']}", headers=alice.h).status_code == 200  # still fine for the owner


@pytest.mark.parametrize("bad_id", ["not-a-uuid", "12345", str(uuid.uuid4())])
def test_malformed_and_unknown_ids_are_404(client, alice, bad_id):
    for suffix in ("", "/download", "/view", "/crypto-info", "/activity", "/shares"):
        assert client.get(f"/api/files/{bad_id}{suffix}", headers=alice.h).status_code == 404


# ----------------------------------------------------------------------------- rename


def test_rename_keeps_the_extension_and_is_audited(client, alice):
    f = upload(client, alice, "draft.pdf", b"x").json()
    r = client.patch(f"/api/files/{f['id']}", headers=alice.h, json={"original_name": "  final   report.PDF "})
    assert r.status_code == 200 and r.json()["original_name"] == "final report.PDF"
    d = client.get(f"/api/files/{f['id']}/download", headers=alice.h)
    assert 'filename="final report.PDF"' in d.headers["content-disposition"]
    ev = [e for e in audit(client, alice, category="files") if e["action"] == "FILE_RENAME"][0]
    assert ev["details"]["from"] == "draft.pdf" and ev["details"]["to"] == "final report.PDF"


@pytest.mark.parametrize("name, message", [("final.docx", "extension"), ("bad/name.pdf", "valid file name"), ('q?.pdf', "valid file name"), ("x" * 260 + ".pdf", None)])
def test_rename_rejections(client, alice, name, message):
    f = upload(client, alice, "draft.pdf", b"x").json()
    r = client.patch(f"/api/files/{f['id']}", headers=alice.h, json={"original_name": name})
    assert r.status_code == 422, r.text
    assert r.json()["detail"][0]["loc"][-1] == "original_name"
    if message:
        assert message in r.json()["detail"][0]["msg"]
    assert client.get(f"/api/files/{f['id']}", headers=alice.h).json()["original_name"] == "draft.pdf"


# ----------------------------------------------------------------------------- delete = crypto-shred


def test_delete_destroys_the_key_the_blob_and_the_shares(client, alice, bob, db, blob_dir):
    f = upload(client, alice, "gone.txt", b"bye").json()
    share(client, alice, f["id"], bob.email)
    assert len(blobs(blob_dir)) == 1

    assert client.delete(f"/api/files/{f['id']}", headers=alice.h).status_code == 204

    rec = row(db, f["id"])
    assert rec.is_deleted is True and rec.wrapped_key == b""  # the key is gone for good
    assert blobs(blob_dir) == []
    assert client.get(f"/api/files/{f['id']}", headers=alice.h).status_code == 404
    assert client.get(f"/api/files/{f['id']}/download", headers=alice.h).status_code == 404
    assert client.get(f"/api/files/{f['id']}", headers=bob.h).status_code == 404
    assert client.get("/api/files", headers=alice.h).json()["total"] == 0
    assert client.get("/api/files/shared-with-me", headers=bob.h).json()["total"] == 0
    assert client.get("/api/shares/outgoing", headers=alice.h).json()["total"] == 0
    assert client.delete(f"/api/files/{f['id']}", headers=alice.h).status_code == 404  # already gone

    log = [e for e in audit(client, alice, category="files") if e["action"] == "FILE_DELETE"][0]
    assert log["file_id"] is None and log["file_name"] == "gone.txt" and log["details"]["crypto_shredded"] is True


def test_a_leftover_blob_after_delete_is_unreadable_even_if_storage_removal_fails(client, alice, bob, db, blob_dir):
    f = upload(client, alice, "gone.txt", b"bye").json()
    saved = blobs(blob_dir)[0].read_bytes()

    real = storage.get_storage()

    class Wrapper:
        def describe(self): return real.describe()
        def write(self, p, d): real.write(p, d)
        def overwrite(self, p, d): real.overwrite(p, d)
        def read(self, p): return real.read(p)
        def delete(self, p): raise StorageError("cannot delete")

    storage.set_storage(Wrapper())
    assert client.delete(f"/api/files/{f['id']}", headers=alice.h).status_code == 204  # deleting still succeeds
    assert blobs(blob_dir)[0].read_bytes() == saved  # the object is still there ...
    assert row(db, f["id"]).wrapped_key == b""  # ... but its key is destroyed, so it can never be decrypted


# ----------------------------------------------------------------------------- encryption details


def test_crypto_info_for_the_owner(client, alice, blob_dir):
    f = upload(client, alice, "details.txt", b"x" * 1000).json()
    info = client.get(f"/api/files/{f['id']}/crypto-info", headers=alice.h).json()
    assert info["cipher_suite"] == "DES-CBC-HMAC-SHA256" and info["key_id"] == "kek-test"
    assert len(info["iv_hex"]) == 16 and len(info["hmac_tag_hex"]) == 64 and info["wrapped_key_size"] == 256
    assert info["plaintext_size"] == 1000 and info["ciphertext_size"] == blobs(blob_dir)[0].stat().st_size == 1008
    assert "Local disk" in info["storage"]
    # only metadata is exposed: no key, key material or plaintext field exists in the response
    assert set(info) == {"cipher_suite", "iv_hex", "hmac_tag_hex", "wrapped_key_size", "key_id", "ciphertext_size", "plaintext_size", "storage"}


def test_file_activity_timeline(client, alice):
    f = upload(client, alice, "log.txt", b"x").json()
    client.get(f"/api/files/{f['id']}/download", headers=alice.h)
    client.patch(f"/api/files/{f['id']}", headers=alice.h, json={"original_name": "log2.txt"})
    page = client.get(f"/api/files/{f['id']}/activity", headers=alice.h).json()
    assert [e["action"] for e in page["items"]] == ["FILE_RENAME", "FILE_DOWNLOAD", "FILE_UPLOAD"]  # newest first
    assert page["items"][0]["is_me"] is True and page["items"][0]["actor_email"] == alice.email
    small = client.get(f"/api/files/{f['id']}/activity", headers=alice.h, params={"page_size": 2, "page": 2}).json()
    assert small["total"] == 3 and len(small["items"]) == 1


# ----------------------------------------------------------------------------- tamper detection


def _only_blob(blob_dir):
    (p,) = blobs(blob_dir)
    return p


def test_a_flipped_bit_in_storage_blocks_the_download_and_alerts_the_owner(client, alice, blob_dir):
    original = os.urandom(5000)
    f = upload(client, alice, "precious.zip", original).json()
    p = _only_blob(blob_dir)
    data = bytearray(p.read_bytes())
    data[len(data) // 2] ^= 0x01
    p.write_bytes(bytes(data))

    r = client.get(f"/api/files/{f['id']}/download", headers=alice.h)
    assert r.status_code == 422 and "Integrity check failed" in r.json()["detail"]
    assert original[:50] not in r.content  # nothing decrypted leaks out

    failure = [e for e in audit(client, alice, category="alerts") if e["action"] == "INTEGRITY_FAILURE"]
    assert len(failure) == 1 and failure[0]["success"] is False and failure[0]["details"]["reason"] == "HMAC mismatch"
    alert = [n for n in notifications(client, alice) if n["type"] == "SECURITY_ALERT"]
    assert alert and "precious.zip" in alert[0]["title"] and alert[0]["link"] == f"/app/files/{f['id']}/activity"


def test_a_recipient_hitting_a_tampered_file_is_blocked_and_the_owner_is_told(client, alice, bob, blob_dir):
    f = upload(client, alice, "shared.zip", b"x" * 2000).json()
    share(client, alice, f["id"], bob.email)
    p = _only_blob(blob_dir)
    p.write_bytes(p.read_bytes()[:-8])  # truncated
    assert client.get(f"/api/files/{f['id']}/download", headers=bob.h).status_code == 422
    assert "INTEGRITY_FAILURE" in actions(client, alice, category="alerts")
    assert any(n["type"] == "SECURITY_ALERT" for n in notifications(client, alice))


def test_a_tampered_file_is_never_shown_in_the_protected_viewer(client, alice, bob, blob_dir):
    original = b"confidential figures " * 40
    f = upload(client, alice, "figures.csv", original).json()
    share(client, alice, f["id"], bob.email, "view")
    p = _only_blob(blob_dir)
    data = bytearray(p.read_bytes())
    data[3] ^= 0x01
    p.write_bytes(bytes(data))

    r = client.get(f"/api/files/{f['id']}/view", headers=bob.h)
    assert r.status_code == 422 and original[:20] not in r.content
    failure = next(e for e in audit(client, alice, category="alerts") if e["action"] == "INTEGRITY_FAILURE")
    assert failure["details"]["stage"] == "preview"
    alert = next(n for n in notifications(client, alice) if n["type"] == "SECURITY_ALERT")
    assert "The preview was blocked" in alert["body"]
    assert "FILE_VIEW" not in actions(client, alice, category="files")


def test_a_missing_storage_object_is_reported_as_an_integrity_failure(client, alice, blob_dir):
    f = upload(client, alice).json()
    _only_blob(blob_dir).unlink()
    r = client.get(f"/api/files/{f['id']}/download", headers=alice.h)
    assert r.status_code == 422
    ev = [e for e in audit(client, alice, category="alerts") if e["action"] == "INTEGRITY_FAILURE"][0]
    assert "missing" in ev["details"]["reason"]


@pytest.mark.parametrize("column", ["iv", "hmac_tag", "wrapped_key", "sha256_fingerprint"])
def test_tampering_with_database_columns_is_also_detected(client, alice, db, column):
    f = upload(client, alice, "x.txt", b"some data to protect").json()
    rec = row(db, f["id"])
    value = getattr(rec, column)
    if isinstance(value, bytes):
        mutated = bytes([value[0] ^ 1]) + value[1:]
    else:
        mutated = ("0" if value[0] != "0" else "1") + value[1:]
    db.execute(update(StoredFile).where(StoredFile.id == rec.id).values(**{column: mutated}))
    db.commit()
    assert client.get(f"/api/files/{f['id']}/download", headers=alice.h).status_code == 422


def test_intact_files_are_not_flagged(client, alice):
    f = upload(client, alice).json()
    assert client.get(f"/api/files/{f['id']}/download", headers=alice.h).status_code == 200
    assert "INTEGRITY_FAILURE" not in actions(client, alice, category="alerts")
    assert client.get("/api/dashboard/summary", headers=alice.h).json()["alerts_7d"]["INTEGRITY_FAILURE"] == 0


# ----------------------------------------------------------------------------- upgradeable crypto


def test_switching_to_aes_gcm_keeps_old_des_files_readable(client, alice, db, monkeypatch):
    old = upload(client, alice, "old.txt", b"encrypted with DES").json()
    monkeypatch.setenv("CIPHER_SUITE", "AES-256-GCM")
    get_settings.cache_clear()
    new = upload(client, alice, "new.txt", b"encrypted with AES" * 100).json()

    assert row(db, old["id"]).cipher_suite == "DES-CBC-HMAC-SHA256"
    rec = row(db, new["id"])
    assert rec.cipher_suite == "AES-256-GCM" and len(rec.iv) == 12 and len(rec.hmac_tag) == 16
    assert client.get(f"/api/files/{old['id']}/download", headers=alice.h).content == b"encrypted with DES"
    assert client.get(f"/api/files/{new['id']}/download", headers=alice.h).content == b"encrypted with AES" * 100
    info = client.get(f"/api/files/{new['id']}/crypto-info", headers=alice.h).json()
    assert info["cipher_suite"] == "AES-256-GCM" and info["ciphertext_size"] == len(b"encrypted with AES" * 100)
