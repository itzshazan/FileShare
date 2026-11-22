"""Encrypted-blob storage on the local disk (offline development and tests). Same interface as the Supabase backend."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

from app.core.storage_base import BlobNotFound, StorageError


class LocalStorage:
    def __init__(self, base_dir: Path) -> None:
        self.base = base_dir.resolve()
        self.base.mkdir(parents=True, exist_ok=True)

    def describe(self) -> str:
        return "Local disk (development)"

    def _resolve(self, path: str) -> Path:
        target = (self.base / path).resolve()
        if self.base != target and self.base not in target.parents:
            raise StorageError("Invalid storage path")
        return target

    def write(self, path: str, data: bytes) -> None:
        target = self._resolve(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        try:
            with open(target, "xb") as fh:  # exclusive: never overwrite (like Supabase upsert=false)
                fh.write(data)
        except FileExistsError as exc:
            raise StorageError("Object already exists") from exc

    def overwrite(self, path: str, data: bytes) -> None:
        target = self._resolve(path)
        fd, tmp = tempfile.mkstemp(dir=target.parent)
        try:
            with os.fdopen(fd, "wb") as fh:
                fh.write(data)
            os.replace(tmp, target)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise

    def read(self, path: str) -> bytes:
        try:
            return self._resolve(path).read_bytes()
        except FileNotFoundError as exc:
            raise BlobNotFound(path) from exc

    def delete(self, path: str) -> None:
        self._resolve(path).unlink(missing_ok=True)
