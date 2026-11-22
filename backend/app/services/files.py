"""Creating, reading and destroying encrypted files."""
from __future__ import annotations

import logging
import mimetypes
import re
from pathlib import PurePosixPath

from fastapi import Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.audit import Action, log_event
from app.core.keys import get_key_wrapper
from app.core.supabase_auth import delete_supabase_user
from app.core.storage import BlobNotFound, StorageError, delete_blob, new_storage_path, read_blob, write_blob
from app.crypto.envelope import decrypt_file, encrypt_file
from app.crypto.suites import IntegrityError, get_suite
from app.models import Share, StoredFile, User

log = logging.getLogger(__name__)

_FORBIDDEN = re.compile(r'[\\/:*?"<>|\x00-\x1f\x7f]')


class IntegrityFailure(Exception):
    """The stored file failed verification (tampered, damaged or missing)."""


def extension_of(name: str) -> str:
    return PurePosixPath(name).suffix.lower()


def has_forbidden_chars(name: str) -> bool:
    """Characters a file name may not contain (same rule as the frontend's rename dialog)."""
    return _FORBIDDEN.search(name) is not None


def sanitize_upload_name(raw: str | None) -> str:
    """The base name of the uploaded file with path separators and unsafe characters replaced."""
    name = (raw or "").replace("\\", "/").split("/")[-1].strip()
    name = _FORBIDDEN.sub("_", name).strip(" .") if name not in ("", ".", "..") else ""
    if len(name) > 255:
        ext = extension_of(name)
        name = name[: 255 - len(ext)] + ext
    return name


def guess_content_type(name: str) -> str:
    return (mimetypes.guess_type(name)[0] or "application/octet-stream")[:100]


def storage_used(db: Session, owner_id: int) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(StoredFile.size_bytes), 0)).where(StoredFile.owner_id == owner_id, StoredFile.is_deleted.is_(False))) or 0)


def create_encrypted_file(db: Session, owner: User, name: str, data: bytes, *, request: Request | None = None) -> StoredFile:
    """Fingerprint, encrypt, wrap keys, store the ciphertext, then insert the row (blob first, so a failed insert is cleaned up)."""
    settings = get_settings()
    enc = encrypt_file(data, suite=get_suite(settings.cipher_suite), wrapper=get_key_wrapper())
    path = new_storage_path(owner.id)
    write_blob(path, enc.ciphertext)  # raises StorageError
    f = StoredFile(
        owner_id=owner.id,
        original_name=name,
        content_type=guess_content_type(name),
        size_bytes=len(data),
        storage_path=path,
        cipher_suite=enc.suite,
        iv=enc.iv,
        hmac_tag=enc.tag,
        wrapped_key=enc.wrapped_key,
        kek_id=enc.kek_id,
        sha256_fingerprint=enc.sha256_hex,
    )
    try:
        db.add(f)
        db.flush()
        log_event(db, Action.FILE_UPLOAD, user=owner, file=f, details={"size_bytes": len(data), "cipher_suite": enc.suite}, request=request)
        db.commit()
    except Exception:
        db.rollback()
        remove_blob_quietly(path)
        raise
    return f


def read_plaintext(f: StoredFile) -> bytes:
    """Download the ciphertext and return the verified plaintext (HMAC first, then decrypt, then fingerprint).

    Raises IntegrityFailure if anything does not verify or the object is missing, StorageError if storage is down.
    """
    try:
        ciphertext = read_blob(f.storage_path)
    except BlobNotFound as exc:
        raise IntegrityFailure("Encrypted object is missing from storage") from exc
    try:
        return decrypt_file(
            ciphertext=ciphertext, iv=f.iv, tag=f.hmac_tag, wrapped_key=f.wrapped_key, suite_name=f.cipher_suite,
            kek_id=f.kek_id, sha256_hex=f.sha256_fingerprint, wrapper=get_key_wrapper(),
        )
    except IntegrityError as exc:
        raise IntegrityFailure(str(exc)) from exc


def remove_blob_quietly(path: str) -> None:
    try:
        delete_blob(path)
    except StorageError:
        # The key is already destroyed, so a leftover blob is unreadable noise; just record it.
        log.warning("Could not delete storage object %s", path, exc_info=True)


def shred_file(db: Session, f: StoredFile) -> str:
    """Crypto-shred: destroy the wrapped key, flag the row deleted, drop its shares. Returns the blob path.

    The caller commits and then calls ``remove_blob_quietly(path)``. Once the key is gone the
    ciphertext can never be decrypted again, even if deleting the blob fails.
    """
    f.wrapped_key = b""
    f.is_deleted = True
    db.execute(delete(Share).where(Share.file_id == f.id))
    return f.storage_path


def delete_account(db: Session, user: User, *, request: Request | None = None) -> None:
    """Delete the user, their files (keys destroyed with the rows), shares and notifications; audit rows are anonymised."""
    supabase_id = user.supabase_user_id
    paths = list(db.scalars(select(StoredFile.storage_path).where(StoredFile.owner_id == user.id, StoredFile.is_deleted.is_(False))))
    log_event(db, Action.ACCOUNT_DELETED, user=user, details={"files_shredded": len(paths)}, request=request)
    db.flush()
    # ON DELETE CASCADE removes files (with their wrapped keys), shares, notifications and reset tokens;
    # ON DELETE SET NULL anonymises audit_logs.user_id.
    db.execute(delete(User).where(User.id == user.id))
    db.commit()
    for path in paths:
        remove_blob_quietly(path)
    if supabase_id is not None:
        delete_supabase_user(supabase_id)  # "delete permanently" must include the Google identity held by Supabase
