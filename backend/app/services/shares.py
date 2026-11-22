"""Share status rules and the single place where file access is authorised."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException, Request
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.audit import Action, log_event
from app.models import Share, StoredFile, User

NOT_FOUND = "File not found or you don’t have access"

Need = Literal["view", "download", "owner"]


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def share_status(share: Share, at: datetime | None = None) -> str:
    at = at or utcnow()
    if share.revoked:
        return "revoked"
    if share.expires_at is not None and share.expires_at <= at:
        return "expired"
    return "active"


def active_clause(at: datetime | None = None):
    at = at or utcnow()
    return and_(Share.revoked.is_(False), or_(Share.expires_at.is_(None), Share.expires_at > at))


def expired_clause(at: datetime | None = None):
    at = at or utcnow()
    return and_(Share.revoked.is_(False), Share.expires_at.is_not(None), Share.expires_at <= at)


def authorize_file(
    db: Session, request: Request | None, user: User, file_id: uuid.UUID, need: Need = "view"
) -> tuple[StoredFile, Share | None]:
    """Return the file (and the caller's share, None for the owner) or raise.

    Denials are written to the audit log (and committed) before the exception is raised, so the
    owner sees ACCESS_DENIED / ACCESS_EXPIRED events. Unrelated users and revoked shares get a
    plain 404 so the existence of a file is not revealed.
    """
    f = db.get(StoredFile, file_id)
    if f is None or f.is_deleted:
        raise HTTPException(404, NOT_FOUND)
    if f.owner_id == user.id:
        return f, None

    def deny(action: str, status_code: int, detail: str, reason: str, extra: dict | None = None) -> HTTPException:
        log_event(db, action, user=user, file=f, success=False, details={"reason": reason, **(extra or {})}, request=request)
        db.commit()
        return HTTPException(status_code, detail)

    share = db.scalar(select(Share).where(Share.file_id == f.id, Share.recipient_id == user.id))
    if share is None:
        raise deny(Action.ACCESS_DENIED, 404, NOT_FOUND, "No access to this file")
    state = share_status(share)
    if state == "revoked":
        raise deny(Action.ACCESS_DENIED, 404, NOT_FOUND, "Share revoked")
    if state == "expired":
        when = share.expires_at.strftime("%d %b %Y, %H:%M UTC")  # type: ignore[union-attr]
        raise deny(
            Action.ACCESS_EXPIRED, 403,
            f"Your access to this file expired on {when}. Ask the owner to share it again.",
            "Share expired", {"expired_at": share.expires_at.isoformat()},  # type: ignore[union-attr]
        )
    if need == "owner":
        raise deny(Action.ACCESS_DENIED, 403, "Only the owner can do this", "Owner-only action")
    if need == "download" and share.permission != "download":
        raise deny(Action.ACCESS_DENIED, 403, "You have view-only access to this file", "View-only permission")
    return f, share
