"""File endpoints (spec §9, rows 12-22)."""
from __future__ import annotations

import logging
import re
from typing import Literal
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Request, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core import notify as notifications
from app.core.audit import Action, log_event
from app.core.deps import CurrentUser, DbSession, FileId
from app.core.ratelimit import upload_limiter
from app.core.storage import StorageError, get_storage
from app.crypto.envelope import KeyMismatchError
from app.crypto.suites import get_suite
from app.models import AuditLog, Share, StoredFile, User, utcnow
from app.schemas import AuditEventOut, CryptoInfoOut, FileOut, Page, RenameIn, ShareCreateIn, ShareOut, field_error
from app.services.files import (
    IntegrityFailure,
    create_encrypted_file,
    extension_of,
    has_forbidden_chars,
    read_plaintext,
    remove_blob_quietly,
    sanitize_upload_name,
    shred_file,
    storage_used,
)
from app.services.serializers import audit_out, file_outs, share_out
from app.services.shares import active_clause, authorize_file

log = logging.getLogger(__name__)
router = APIRouter(prefix="/files", tags=["files"])

# "Type" filter in the UI -> file extensions
TYPE_GROUPS: dict[str, tuple[str, ...]] = {
    "pdf": (".pdf",),
    "images": (".png", ".jpg", ".jpeg"),
    "documents": (".docx", ".pptx"),
    "spreadsheets": (".xlsx", ".csv"),
    "archives": (".zip",),
    "text": (".txt",),
}

# File types the protected viewer can draw (GET /files/{id}/view), with the type it is served as.
PREVIEW_TYPES: dict[str, str] = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
    ".csv": "text/csv; charset=utf-8",
}


def _like_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _content_disposition(name: str) -> str:
    fallback = re.sub(r'[^\x20-\x7e]|["\\]', "_", name)
    return f"attachment; filename=\"{fallback}\"; filename*=UTF-8''{quote(name, safe='')}"


@router.get("", response_model=Page[FileOut])
def list_files(
    user: CurrentUser,
    db: DbSession,
    q: str = "",
    file_type: str = Query("", alias="type"),
    sort: Literal["created_at", "name", "size"] = "created_at",
    order: Literal["asc", "desc"] = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
) -> Page[FileOut]:
    where = [StoredFile.owner_id == user.id, StoredFile.is_deleted.is_(False)]
    if q.strip():
        where.append(StoredFile.original_name.ilike(f"%{_like_escape(q.strip())}%", escape="\\"))
    if file_type:
        exts = TYPE_GROUPS.get(file_type)
        if exts is None:
            raise HTTPException(422, [{"loc": ["query", "type"], "msg": "Unknown file type", "type": "value_error"}])
        where.append(or_(*[func.lower(StoredFile.original_name).like(f"%{e}") for e in exts]))

    column = {"created_at": StoredFile.created_at, "name": func.lower(StoredFile.original_name), "size": StoredFile.size_bytes}[sort]
    ordering = column.asc() if order == "asc" else column.desc()
    total = db.scalar(select(func.count()).select_from(StoredFile).where(*where)) or 0
    files = db.scalars(select(StoredFile).where(*where).order_by(ordering, StoredFile.id).limit(page_size).offset((page - 1) * page_size)).all()
    return Page[FileOut](items=file_outs(db, user, files), total=total, page=page, page_size=page_size)


@router.get("/shared-with-me", response_model=Page[FileOut])
def shared_with_me(
    user: CurrentUser,
    db: DbSession,
    q: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
) -> Page[FileOut]:
    where = [Share.recipient_id == user.id, active_clause(), StoredFile.is_deleted.is_(False)]
    if q.strip():
        where.append(StoredFile.original_name.ilike(f"%{_like_escape(q.strip())}%", escape="\\"))
    base = select(StoredFile, Share).join(Share, Share.file_id == StoredFile.id).where(*where)
    total = db.scalar(select(func.count()).select_from(StoredFile).join(Share, Share.file_id == StoredFile.id).where(*where)) or 0
    rows = db.execute(base.order_by(Share.created_at.desc(), Share.id.desc()).limit(page_size).offset((page - 1) * page_size)).all()
    files = [f for f, _ in rows]
    return Page[FileOut](items=file_outs(db, user, files, {f.id: s for f, s in rows}), total=total, page=page, page_size=page_size)


@router.post("", status_code=201, response_model=FileOut)
def upload(request: Request, file: UploadFile, user: CurrentUser, db: DbSession) -> FileOut:
    s = get_settings()
    upload_limiter.check(f"user:{user.id}")
    name = sanitize_upload_name(file.filename)

    def reject(status_code: int, detail: str) -> HTTPException:
        log_event(db, Action.FILE_UPLOAD_REJECTED, user=user, success=False, details={"file_name": name or (file.filename or "")[:100], "reason": detail}, request=request)
        db.commit()
        return HTTPException(status_code, detail)

    if not name:
        raise reject(422, "Invalid file name")
    if extension_of(name) not in s.allowed_extension_set:
        raise reject(415, "File type not allowed")
    data = file.file.read(s.max_upload_bytes + 1)  # never read more than one byte past the limit
    if not data:
        raise reject(422, "File is empty")
    if len(data) > s.max_upload_bytes:
        raise reject(413, f"File is larger than {s.max_upload_mb} MB")
    if storage_used(db, user.id) + len(data) > s.storage_quota_bytes:
        raise reject(413, "Storage quota exceeded")
    try:
        f = create_encrypted_file(db, user, name, data, request=request)
    except StorageError:
        log.exception("Storage failure during upload")
        raise HTTPException(503, "Storage is temporarily unavailable. Please try again.") from None
    return file_outs(db, user, [f])[0]


@router.get("/{file_id}", response_model=FileOut)
def get_file(file_id: FileId, request: Request, user: CurrentUser, db: DbSession) -> FileOut:
    f, share = authorize_file(db, request, user, file_id, "view")
    return file_outs(db, user, [f], {f.id: share} if share else None)[0]


@router.patch("/{file_id}", response_model=FileOut)
def rename_file(file_id: FileId, body: RenameIn, request: Request, user: CurrentUser, db: DbSession) -> FileOut:
    f, _ = authorize_file(db, request, user, file_id, "owner")
    name = " ".join(body.original_name.split())
    if not name or len(name) > 255 or has_forbidden_chars(name):
        raise field_error("original_name", "Enter a valid file name")
    if extension_of(name) != extension_of(f.original_name):
        raise field_error("original_name", "The file extension cannot change")
    old, f.original_name = f.original_name, name
    log_event(db, Action.FILE_RENAME, user=user, file=f, details={"from": old, "to": name}, request=request)
    db.commit()
    return file_outs(db, user, [f])[0]


@router.delete("/{file_id}", status_code=204)
def delete_file(file_id: FileId, request: Request, user: CurrentUser, db: DbSession) -> Response:
    f, _ = authorize_file(db, request, user, file_id, "owner")
    log_event(db, Action.FILE_DELETE, user=user, file=f, details={"crypto_shredded": True, "size_bytes": f.size_bytes}, request=request)
    path = shred_file(db, f)
    db.commit()
    remove_blob_quietly(path)
    return Response(status_code=204)


def _verified_plaintext(db: Session, request: Request, user: User, f: StoredFile, stage: Literal["download", "preview"]) -> bytes:
    """Decrypt and verify the file, turning every failure into the matching HTTP error (and alerting the owner on tampering)."""
    try:
        return read_plaintext(f)
    except IntegrityFailure as exc:
        log_event(db, Action.INTEGRITY_FAILURE, user=user, file=f, success=False, details={"reason": str(exc), "stage": stage}, request=request)
        notifications.notify(
            db, f.owner_id, notifications.SECURITY_ALERT, f"Integrity check failed on {f.original_name}",
            f"The stored file did not pass verification. The {stage} was blocked.", f"/app/files/{f.id}/activity",
        )
        db.commit()
        raise HTTPException(422, "Integrity check failed: the stored file may have been modified.") from None
    except StorageError:
        log.exception("Storage failure during %s", stage)
        raise HTTPException(503, "Storage is temporarily unavailable. Please try again.") from None
    except KeyMismatchError:
        log.exception("Key-encryption-key mismatch")
        raise HTTPException(500, "Server key configuration error") from None


@router.get("/{file_id}/view")
def view_file(file_id: FileId, request: Request, user: CurrentUser, db: DbSession) -> Response:
    """The verified file for the protected in-browser viewer.

    Unlike /download this only needs view access, so "View only" recipients can read the file without
    being offered a copy: the app draws it on a canvas with the viewer's name stamped across it, and the
    response is never cached. Only types the viewer can draw are served.
    """
    f, _share = authorize_file(db, request, user, file_id, "view")
    media_type = PREVIEW_TYPES.get(extension_of(f.original_name))
    if media_type is None:
        raise HTTPException(415, "This file type can’t be previewed. Ask the owner for download access.")
    data = _verified_plaintext(db, request, user, f, "preview")
    log_event(db, Action.FILE_VIEW, user=user, file=f, details={"hmac": "verified", "sha256": "match"}, request=request)
    db.commit()
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": "inline",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store, private",
            # If the response is ever opened directly, nothing in it may run or load anything.
            "Content-Security-Policy": "sandbox; default-src 'none'",
        },
    )


@router.get("/{file_id}/download")
def download_file(file_id: FileId, request: Request, user: CurrentUser, db: DbSession) -> Response:
    f, _share = authorize_file(db, request, user, file_id, "download")
    data = _verified_plaintext(db, request, user, f, "download")
    log_event(db, Action.FILE_DOWNLOAD, user=user, file=f, details={"hmac": "verified", "sha256": "match"}, request=request)
    if f.owner_id != user.id:
        notifications.notify(
            db, f.owner_id, notifications.FILE_DOWNLOADED, f"{f.original_name} was downloaded",
            f"{user.full_name} downloaded your file. HMAC verified.", f"/app/files/{f.id}/activity",
        )
    db.commit()
    return Response(
        content=data,
        media_type=f.content_type,
        headers={"Content-Disposition": _content_disposition(f.original_name), "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store"},
    )


@router.get("/{file_id}/crypto-info", response_model=CryptoInfoOut)
def crypto_info(file_id: FileId, request: Request, user: CurrentUser, db: DbSession) -> CryptoInfoOut:
    f, _ = authorize_file(db, request, user, file_id, "owner")
    return CryptoInfoOut(
        cipher_suite=f.cipher_suite,
        iv_hex=f.iv.hex(),
        hmac_tag_hex=f.hmac_tag.hex(),
        wrapped_key_size=len(f.wrapped_key),
        key_id=f.kek_id,
        ciphertext_size=get_suite(f.cipher_suite).ciphertext_length(f.size_bytes),
        plaintext_size=f.size_bytes,
        storage=get_storage().describe(),
    )


@router.get("/{file_id}/activity", response_model=Page[AuditEventOut])
def file_activity(
    file_id: FileId, request: Request, user: CurrentUser, db: DbSession,
    page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
) -> Page[AuditEventOut]:
    f, _ = authorize_file(db, request, user, file_id, "owner")
    total = db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.file_id == f.id)) or 0
    rows = db.execute(
        select(AuditLog, User.email)
        .outerjoin(User, User.id == AuditLog.user_id)
        .where(AuditLog.file_id == f.id)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(page_size).offset((page - 1) * page_size)
    ).all()
    items = [audit_out(row, user, email, f.original_name, True) for row, email in rows]
    return Page[AuditEventOut](items=items, total=total, page=page, page_size=page_size)


@router.get("/{file_id}/shares", response_model=list[ShareOut])
def list_file_shares(file_id: FileId, request: Request, user: CurrentUser, db: DbSession) -> list[ShareOut]:
    f, _ = authorize_file(db, request, user, file_id, "owner")
    rows = db.execute(
        select(Share, User).join(User, User.id == Share.recipient_id).where(Share.file_id == f.id).order_by(Share.created_at.desc(), Share.id.desc())
    ).all()
    return [share_out(share, f.original_name, recipient) for share, recipient in rows]


@router.post("/{file_id}/shares", status_code=201, response_model=ShareOut)
def create_share(file_id: FileId, body: ShareCreateIn, request: Request, user: CurrentUser, db: DbSession) -> ShareOut:
    f, _ = authorize_file(db, request, user, file_id, "owner")
    recipient = db.scalar(select(User).where(User.email == body.recipient_email, User.is_active.is_(True)))
    if recipient is None:
        raise HTTPException(404, "No registered user with that email")
    if recipient.id == user.id:
        raise HTTPException(400, "You already own this file")
    now = utcnow()
    if body.expires_at is not None and body.expires_at <= now:
        raise field_error("expires_at", "Expiry must be in the future")

    share = db.scalar(select(Share).where(Share.file_id == f.id, Share.recipient_id == recipient.id))
    if share is None:
        share = Share(file_id=f.id, owner_id=user.id, recipient_id=recipient.id, permission=body.permission, expires_at=body.expires_at)
        db.add(share)
    else:  # sharing again updates the existing share (one share per file and recipient) and re-activates it
        share.permission, share.expires_at, share.revoked, share.created_at = body.permission, body.expires_at, False, now
    db.flush()
    log_event(
        db, Action.FILE_SHARE, user=user, file=f, request=request,
        details={"recipient": recipient.email, "permission": body.permission, "expires_at": body.expires_at.isoformat() if body.expires_at else None},
    )
    when = f" · Expires {body.expires_at.strftime('%d %b %Y, %H:%M UTC')}" if body.expires_at else ""
    notifications.notify(
        db, recipient.id, notifications.SHARE_RECEIVED, f"{user.full_name} shared {f.original_name} with you",
        f"Permission: {'Can download' if body.permission == 'download' else 'View only'}{when}", f"/app/files/{f.id}/overview",
    )
    db.commit()
    return share_out(share, f.original_name, recipient)
