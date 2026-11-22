"""Encrypted-blob storage: Supabase Storage (private bucket) or the local disk.

Only ciphertext is ever stored. The four functions at the bottom are the interface the rest
of the app uses; ``STORAGE_BACKEND=local|supabase`` picks the implementation.
"""
from __future__ import annotations

import logging

from app.config import get_settings
from app.core.storage_base import BlobNotFound, StorageBackend, StorageError, new_storage_path
from app.core.storage_local import LocalStorage

log = logging.getLogger(__name__)

__all__ = [
    "BlobNotFound", "StorageError", "SupabaseStorage", "delete_blob", "get_storage", "new_storage_path",
    "read_blob", "reset_storage", "set_storage", "write_blob",
]

_CONTENT_TYPE = "application/octet-stream"


class SupabaseStorage:
    """Private bucket accessed with the server-side secret key (never exposed to the browser)."""

    def __init__(self, url: str, secret_key: str, bucket: str) -> None:
        from supabase import create_client  # imported lazily: only needed for STORAGE_BACKEND=supabase

        self.bucket_name = bucket
        self._bucket = create_client(url, secret_key).storage.from_(bucket)

    def describe(self) -> str:
        return f"Supabase Storage · private bucket ({self.bucket_name})"

    @staticmethod
    def _is_missing(exc: Exception) -> bool:
        status = str(getattr(exc, "status", ""))
        text = str(exc).lower()
        return status in ("400", "404") or "not found" in text or "not_found" in text

    def write(self, path: str, data: bytes) -> None:
        try:
            self._bucket.upload(path, data, {"content-type": _CONTENT_TYPE, "upsert": "false"})
        except Exception as exc:  # noqa: BLE001 - SDK raises several exception types
            raise StorageError(f"Upload failed: {exc}") from exc

    def overwrite(self, path: str, data: bytes) -> None:
        try:
            self._bucket.update(path, data, {"content-type": _CONTENT_TYPE})
        except Exception as exc:  # noqa: BLE001
            raise StorageError(f"Update failed: {exc}") from exc

    def read(self, path: str) -> bytes:
        try:
            return bytes(self._bucket.download(path))
        except Exception as exc:  # noqa: BLE001
            if self._is_missing(exc):
                raise BlobNotFound(path) from exc
            raise StorageError(f"Download failed: {exc}") from exc

    def delete(self, path: str) -> None:
        try:
            self._bucket.remove([path])
        except Exception as exc:  # noqa: BLE001
            raise StorageError(f"Delete failed: {exc}") from exc


_storage: StorageBackend | None = None


def get_storage() -> StorageBackend:
    global _storage
    if _storage is None:
        s = get_settings()
        if s.storage_backend == "supabase":
            _storage = SupabaseStorage(s.supabase_url, s.supabase_secret_key, s.supabase_bucket)
        else:
            _storage = LocalStorage(s.local_storage_dir)
    return _storage


def set_storage(backend: StorageBackend | None) -> None:
    """Inject a backend (tests)."""
    global _storage
    _storage = backend


def reset_storage() -> None:
    set_storage(None)


def write_blob(path: str, data: bytes) -> None:
    get_storage().write(path, data)


def read_blob(path: str) -> bytes:
    return get_storage().read(path)


def delete_blob(path: str) -> None:
    get_storage().delete(path)
