"""Turn ORM rows into the response shapes the frontend expects."""
from __future__ import annotations

import uuid
from collections import defaultdict
from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.audit import Action
from app.core.netinfo import parse_device
from app.models import AuditLog, Notification, Share, StoredFile, User
from app.schemas import AuditEventOut, FileOut, NotificationOut, ShareOut, UserOut
from app.services.accounts import has_password
from app.services.shares import active_clause, share_status


def user_out(db: Session, user: User) -> UserOut:
    # "Failed attempts since last login": wrong passwords after the previous sign-in (the one shown as "Last login").
    since = user.prev_login_at or user.created_at
    failed = db.scalar(
        select(func.count()).select_from(AuditLog).where(
            AuditLog.user_id == user.id, AuditLog.action == Action.LOGIN_FAILED, AuditLog.created_at > since
        )
    )
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        preferences=dict(user.preferences or {}),
        last_login_at=user.prev_login_at,
        last_login_ip=user.prev_login_ip,
        failed_attempts_since_login=int(failed or 0),
        has_password=has_password(user),
        google_linked=user.supabase_user_id is not None,
        password_changed_at=user.password_changed_at,
        created_at=user.created_at,
    )


def file_outs(db: Session, viewer: User, files: Sequence[StoredFile], my_shares: dict[uuid.UUID, Share] | None = None) -> list[FileOut]:
    """FileOut for each file. `my_shares` maps file id -> the viewer's share for files they do not own."""
    my_shares = my_shares or {}
    owned_ids = [f.id for f in files if f.owner_id == viewer.id]
    previews: dict[uuid.UUID, list[str]] = defaultdict(list)
    if owned_ids:
        rows = db.execute(
            select(Share.file_id, User.email)
            .join(User, User.id == Share.recipient_id)
            .where(Share.file_id.in_(owned_ids), active_clause())
            .order_by(Share.created_at)
        )
        for file_id, email in rows:
            previews[file_id].append(email)
    owners = {u.id: u for u in db.scalars(select(User).where(User.id.in_({f.owner_id for f in files})))} if files else {}

    out: list[FileOut] = []
    for f in files:
        owner = owners[f.owner_id]
        mine = f.owner_id == viewer.id
        share = None if mine else my_shares.get(f.id)
        out.append(
            FileOut(
                id=str(f.id),
                original_name=f.original_name,
                content_type=f.content_type,
                size_bytes=f.size_bytes,
                created_at=f.created_at,
                owner_email=owner.email,
                owner_name=owner.full_name,
                permission="owner" if mine else (share.permission if share else "view"),  # type: ignore[arg-type]
                share_count=len(previews[f.id]) if mine else 0,
                shared_with_preview=previews[f.id] if mine else [],
                sha256=f.sha256_fingerprint,
                share_id=share.id if share else None,
                expires_at=share.expires_at if share else None,
                shared_at=share.created_at if share else None,
            )
        )
    return out


def share_out(share: Share, file_name: str, recipient: User) -> ShareOut:
    return ShareOut(
        id=share.id,
        file_id=str(share.file_id),
        file_name=file_name,
        recipient_email=recipient.email,
        recipient_name=recipient.full_name,
        permission=share.permission,  # type: ignore[arg-type]
        expires_at=share.expires_at,
        revoked=share.revoked,
        status=share_status(share),  # type: ignore[arg-type]
        created_at=share.created_at,
    )


def audit_out(row: AuditLog, viewer: User, actor_email: str | None, file_name: str | None, file_exists: bool) -> AuditEventOut:
    details = dict(row.details or {})
    return AuditEventOut(
        id=row.id,
        action=row.action,
        success=row.success,
        actor_email=actor_email,
        is_me=row.user_id == viewer.id,
        file_id=str(row.file_id) if row.file_id and file_exists else None,
        file_name=file_name if file_exists and file_name else details.get("file_name"),
        ip=row.ip_address or "-",
        user_agent=row.user_agent or "",
        device=parse_device(row.user_agent),
        details=details,
        created_at=row.created_at,
    )


def notification_out(n: Notification) -> NotificationOut:
    return NotificationOut(id=n.id, type=n.type, title=n.title, body=n.body or "", link=n.link or "", read=n.is_read, created_at=n.created_at)
