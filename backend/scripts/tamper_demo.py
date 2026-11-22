"""Flip one bit of a stored ciphertext to demonstrate integrity checking.

    python -m scripts.tamper_demo <file-id>      # then download the file in the app: "Integrity check failed"

Works with both storage backends (local disk and Supabase Storage). The file stays tampered until you delete it.
"""
from __future__ import annotations

import argparse
import sys
import uuid

from sqlalchemy import select

from app.config import get_settings
from app.core.storage import get_storage
from app.database import get_session_factory, init_engine
from app.models import StoredFile


def tamper_file(file_id: uuid.UUID) -> str:
    """Flip the lowest bit of the middle byte of the stored ciphertext. Returns the storage path."""
    with get_session_factory()() as db:
        f = db.scalar(select(StoredFile).where(StoredFile.id == file_id))
        if f is None or f.is_deleted:
            raise SystemExit(f"No such file: {file_id}")
        storage = get_storage()
        data = bytearray(storage.read(f.storage_path))
        data[len(data) // 2] ^= 0x01
        storage.overwrite(f.storage_path, bytes(data))
        return f.storage_path


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("file_id", type=uuid.UUID)
    args = p.parse_args(argv)
    if get_settings().is_production:
        print("Refusing to tamper with files in a production environment.", file=sys.stderr)
        return 1
    init_engine(get_settings().database_url)
    path = tamper_file(args.file_id)
    print(f"Flipped one bit in {path}. Download the file in the app to see the integrity check fail.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
