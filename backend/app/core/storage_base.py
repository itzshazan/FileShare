"""Storage interface shared by the local and Supabase backends."""
from __future__ import annotations

import secrets
from typing import Protocol


class StorageError(Exception):
    """The storage service failed (network, permissions, ...)."""


class BlobNotFound(StorageError):
    """The object does not exist in storage."""


class StorageBackend(Protocol):
    def describe(self) -> str: ...
    def write(self, path: str, data: bytes) -> None: ...
    def overwrite(self, path: str, data: bytes) -> None: ...
    def read(self, path: str) -> bytes: ...
    def delete(self, path: str) -> None: ...


def new_storage_path(owner_id: int) -> str:
    # e.g. "u42/9f1c...e7.enc": random name, grouped per user for easy cleanup
    return f"u{owner_id}/{secrets.token_hex(16)}.enc"
