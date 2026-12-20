"""Audit trail: one row per security-relevant event."""
from __future__ import annotations

import uuid
from typing import Any

from fastapi import Request
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.netinfo import client_ip, user_agent
from app.models import AuditLog, StoredFile, User


class Action:
    LOGIN_SUCCESS = "LOGIN_SUCCESS"
    LOGIN_FAILED = "LOGIN_FAILED"
    ACCOUNT_LOCKED = "ACCOUNT_LOCKED"
    LOGOUT = "LOGOUT"
    PASSWORD_CHANGED = "PASSWORD_CHANGED"
    PASSWORD_RESET = "PASSWORD_RESET"
    ACCOUNT_DELETED = "ACCOUNT_DELETED"
    FILE_UPLOAD = "FILE_UPLOAD"
    FILE_UPLOAD_REJECTED = "FILE_UPLOAD_REJECTED"
    FILE_DOWNLOAD = "FILE_DOWNLOAD"
    FILE_VIEW = "FILE_VIEW"
    FILE_RENAME = "FILE_RENAME"
    FILE_DELETE = "FILE_DELETE"
    FILE_SHARE = "FILE_SHARE"
    SHARE_UPDATE = "SHARE_UPDATE"
    SHARE_REVOKE = "SHARE_REVOKE"
    SHARE_REMOVED_BY_RECIPIENT = "SHARE_REMOVED_BY_RECIPIENT"
    ACCESS_DENIED = "ACCESS_DENIED"
    ACCESS_EXPIRED = "ACCESS_EXPIRED"
    INTEGRITY_FAILURE = "INTEGRITY_FAILURE"
    CONTACT_MESSAGE = "CONTACT_MESSAGE"


# /audit?category=... (spec §9.2)
CATEGORIES: dict[str, list[str]] = {
    "sign-ins": [Action.LOGIN_SUCCESS, Action.LOGIN_FAILED, Action.ACCOUNT_LOCKED, Action.LOGOUT, Action.PASSWORD_CHANGED, Action.PASSWORD_RESET],
    "files": [
        Action.FILE_UPLOAD, Action.FILE_DOWNLOAD, Action.FILE_VIEW, Action.FILE_RENAME, Action.FILE_DELETE, Action.FILE_SHARE,
        Action.SHARE_UPDATE, Action.SHARE_REVOKE, Action.SHARE_REMOVED_BY_RECIPIENT,
    ],
    "alerts": [
        Action.LOGIN_FAILED, Action.ACCOUNT_LOCKED, Action.ACCESS_DENIED, Action.ACCESS_EXPIRED,
        Action.INTEGRITY_FAILURE, Action.FILE_UPLOAD_REJECTED,
    ],
}
ALERT_ACTIONS = CATEGORIES["alerts"]


def log_event(
    db: Session,
    action: str,
    *,
    user: User | None = None,
    user_id: int | None = None,
    file: StoredFile | None = None,
    file_id: uuid.UUID | None = None,
    success: bool = True,
    details: dict[str, Any] | None = None,
    request: Request | None = None,
) -> AuditLog:
    """Add an audit row to the current transaction (the caller commits)."""
    info = dict(details or {})
    if file is not None:
        file_id = file.id
        info.setdefault("file_name", file.original_name)  # survives renames/deletes in the log
    row = AuditLog(
        user_id=user.id if user is not None else user_id,
        action=action,
        file_id=file_id,
        success=success,
        ip_address=client_ip(request),
        user_agent=user_agent(request),
        details=info,
    )
    db.add(row)
    return row


def visible_to(user: User):
    """Events a user may see: their own actions, and everything that happened to files they own."""
    return or_(AuditLog.user_id == user.id, AuditLog.file_id.in_(select(StoredFile.id).where(StoredFile.owner_id == user.id)))
