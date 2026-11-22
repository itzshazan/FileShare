"""Storage backends. The Supabase adapter is tested against a fake bucket (no network, no credentials)."""
from __future__ import annotations

import re

import pytest

from app.core import storage
from app.core.storage_base import BlobNotFound, StorageError, new_storage_path
from app.core.storage_local import LocalStorage
from tests.helpers import upload

# ----------------------------------------------------------------------------- paths


def test_storage_paths_are_random_and_grouped_per_user():
    a, b = new_storage_path(42), new_storage_path(42)
    assert a != b and re.fullmatch(r"u42/[0-9a-f]{32}\.enc", a)


# ----------------------------------------------------------------------------- local disk


def test_local_storage_roundtrip_and_no_silent_overwrite(tmp_path):
    s = LocalStorage(tmp_path)
    s.write("u1/a.enc", b"one")
    assert s.read("u1/a.enc") == b"one"
    with pytest.raises(StorageError, match="exists"):
        s.write("u1/a.enc", b"two")
    s.overwrite("u1/a.enc", b"three")  # explicit overwrite (tamper demo) is allowed
    assert s.read("u1/a.enc") == b"three"
    s.delete("u1/a.enc")
    s.delete("u1/a.enc")  # deleting twice is fine
    with pytest.raises(BlobNotFound):
        s.read("u1/a.enc")


@pytest.mark.parametrize("bad", ["../escape.enc", "u1/../../escape.enc", "/etc/passwd", "..\\escape.enc"])
def test_local_storage_blocks_path_traversal(tmp_path, bad):
    base = tmp_path / "store"
    s = LocalStorage(base)
    with pytest.raises(StorageError):
        s.write(bad, b"x")
    assert not (tmp_path / "escape.enc").exists()


# ----------------------------------------------------------------------------- Supabase adapter with a fake bucket


class FakeBucket:
    def __init__(self):
        self.objects: dict[str, bytes] = {}
        self.calls: list[tuple] = []
        self.fail_with: Exception | None = None

    def upload(self, path, data, options=None):
        self.calls.append(("upload", path, options))
        if self.fail_with:
            raise self.fail_with
        if path in self.objects and (options or {}).get("upsert") != "true":
            raise RuntimeError("The resource already exists")
        self.objects[path] = bytes(data)

    def update(self, path, data, options=None):
        self.calls.append(("update", path, options))
        self.objects[path] = bytes(data)

    def download(self, path, *_a, **_k):
        self.calls.append(("download", path))
        if self.fail_with:
            raise self.fail_with
        if path not in self.objects:
            from storage3.exceptions import StorageApiError

            raise StorageApiError("Object not found", "not_found", 400)
        return self.objects[path]

    def remove(self, paths):
        self.calls.append(("remove", tuple(paths)))
        for p in paths:
            self.objects.pop(p, None)
        return []


@pytest.fixture()
def fake_supabase(monkeypatch):
    import supabase

    bucket = FakeBucket()
    created = {}

    class FakeClient:
        class storage:  # noqa: N801
            @staticmethod
            def from_(name):
                created["bucket"] = name
                return bucket

    def fake_create_client(url, key):
        created["url"], created["key"] = url, key
        return FakeClient()

    monkeypatch.setattr(supabase, "create_client", fake_create_client)
    return bucket, created


def test_supabase_adapter_uses_the_documented_calls(fake_supabase):
    bucket, created = fake_supabase
    s = storage.SupabaseStorage("https://abc.supabase.co", "sb_secret_x", "encrypted-files")
    assert created == {"url": "https://abc.supabase.co", "key": "sb_secret_x", "bucket": "encrypted-files"}
    s.write("u1/a.enc", b"ciphertext")
    assert bucket.calls[-1] == ("upload", "u1/a.enc", {"content-type": "application/octet-stream", "upsert": "false"})
    assert s.read("u1/a.enc") == b"ciphertext"
    s.overwrite("u1/a.enc", b"changed")
    assert bucket.calls[-1][0] == "update" and s.read("u1/a.enc") == b"changed"
    s.delete("u1/a.enc")
    assert bucket.calls[-1] == ("remove", ("u1/a.enc",)) and "u1/a.enc" not in bucket.objects
    assert "Supabase Storage" in s.describe() and "encrypted-files" in s.describe()


def test_supabase_adapter_maps_errors(fake_supabase):
    bucket, _ = fake_supabase
    s = storage.SupabaseStorage("https://abc.supabase.co", "k", "b")
    with pytest.raises(BlobNotFound):
        s.read("missing.enc")
    from storage3.exceptions import StorageApiError

    bucket.fail_with = StorageApiError("upstream exploded", "internal", 500)
    with pytest.raises(StorageError) as exc:
        s.read("anything.enc")
    assert not isinstance(exc.value, BlobNotFound)
    with pytest.raises(StorageError):
        s.write("x.enc", b"x")
    bucket.fail_with = None
    s.write("x.enc", b"1")
    with pytest.raises(StorageError):  # the bucket refuses to overwrite (upsert=false)
        s.write("x.enc", b"2")


def test_the_whole_app_works_on_the_supabase_backend(client, alice, monkeypatch, fake_supabase):
    from app.config import get_settings

    bucket, _ = fake_supabase
    monkeypatch.setenv("STORAGE_BACKEND", "supabase")
    monkeypatch.setenv("SUPABASE_URL", "https://abc.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_test")
    get_settings.cache_clear()
    storage.reset_storage()

    f = upload(client, alice, "cloud.txt", b"stored in a private bucket").json()
    (path,) = bucket.objects
    assert path.startswith(f"u{alice.id}/") and b"private bucket" not in bucket.objects[path]
    assert client.get(f"/api/files/{f['id']}/download", headers=alice.h).content == b"stored in a private bucket"
    assert "Supabase Storage" in client.get(f"/api/files/{f['id']}/crypto-info", headers=alice.h).json()["storage"]

    tampered = bytearray(bucket.objects[path])
    tampered[0] ^= 1
    bucket.objects[path] = bytes(tampered)  # what the dashboard "Replace" step of the tamper demo does
    assert client.get(f"/api/files/{f['id']}/download", headers=alice.h).status_code == 422

    assert client.delete(f"/api/files/{f['id']}", headers=alice.h).status_code == 204
    assert bucket.objects == {}
