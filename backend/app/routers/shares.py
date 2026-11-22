"""Share management endpoints (spec §9, rows 23-25)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core import notify as notifications
from app.core.audit import Action, log_event
from app.core.deps import CurrentUser, DbSession
from app.models import Share, StoredFile, User, utcnow
from app.schemas import Page, ShareOut, ShareUpdateIn, field_error
from app.services.serializers import share_out
from app.services.shares import active_clause, expired_clause

router = APIRouter(prefix="/shares", tags=["shares"])

NOT_FOUND = "Share not found"


@router.get("/outgoing", response_model=Page[ShareOut])
def outgoing_shares(
    user: CurrentUser,
    db: DbSession,
    status: str = "",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
) -> Page[ShareOut]:
    """Every share I created. `status` is active | expired | revoked (empty = all)."""
    where = [Share.owner_id == user.id, StoredFile.is_deleted.is_(False)]
    if status == "active":
        where.append(active_clause())
    elif status == "expired":
        where.append(expired_clause())
    elif status == "revoked":
        where.append(Share.revoked.is_(True))
    elif status:
        raise HTTPException(422, [{"loc": ["query", "status"], "msg": "Must be active, expired or revoked", "type": "value_error"}])

    total = db.scalar(select(func.count()).select_from(Share).join(StoredFile, StoredFile.id == Share.file_id).where(*where)) or 0
    rows = db.execute(
        select(Share, StoredFile.original_name, User)
        .join(StoredFile, StoredFile.id == Share.file_id)
        .join(User, User.id == Share.recipient_id)
        .where(*where)
        .order_by(Share.created_at.desc(), Share.id.desc())
        .limit(page_size).offset((page - 1) * page_size)
    ).all()
    items = [share_out(share, name, recipient) for share, name, recipient in rows]
    return Page[ShareOut](items=items, total=total, page=page, page_size=page_size)


def _owned_share(db: Session, user: User, share_id: int) -> tuple[Share, StoredFile, User]:
    row = db.execute(
        select(Share, StoredFile, User)
        .join(StoredFile, StoredFile.id == Share.file_id)
        .join(User, User.id == Share.recipient_id)
        .where(Share.id == share_id, Share.owner_id == user.id, StoredFile.is_deleted.is_(False))
    ).first()
    if row is None:
        raise HTTPException(404, NOT_FOUND)
    return row[0], row[1], row[2]


@router.patch("/{share_id}", response_model=ShareOut)
def update_share(share_id: int, body: ShareUpdateIn, request: Request, user: CurrentUser, db: DbSession) -> ShareOut:
    share, f, recipient = _owned_share(db, user, share_id)
    sent = body.model_fields_set
    changes: dict[str, object] = {}
    if body.permission is not None:
        share.permission = body.permission
        changes["permission"] = body.permission
    if "expires_at" in sent:
        if body.expires_at is not None and body.expires_at <= utcnow():
            raise field_error("expires_at", "Expiry must be in the future")
        share.expires_at = body.expires_at
        changes["expires_at"] = body.expires_at.isoformat() if body.expires_at else None
    revoking = False
    if body.revoked is not None:
        revoking = body.revoked and not share.revoked
        share.revoked = body.revoked
        changes["revoked"] = body.revoked

    if revoking:
        log_event(db, Action.SHARE_REVOKE, user=user, file=f, details={"recipient": recipient.email}, request=request)
        notifications.notify(db, recipient.id, notifications.SHARE_REVOKED, f"Your access to {f.original_name} was revoked", "The owner removed your access.", "/app/files/shared-with-me")
    else:
        log_event(db, Action.SHARE_UPDATE, user=user, file=f, details={"recipient": recipient.email, **changes}, request=request)
        notifications.notify(
            db, recipient.id, notifications.SHARE_UPDATED, f"Access to {f.original_name} was updated",
            f"Permission: {'Can download' if share.permission == 'download' else 'View only'}", f"/app/files/{f.id}/overview",
        )
    db.commit()
    return share_out(share, f.original_name, recipient)


@router.delete("/{share_id}", status_code=204)
def delete_share(share_id: int, request: Request, user: CurrentUser, db: DbSession) -> Response:
    """Owner: revoke the share. Recipient: remove the file from their own list."""
    share = db.get(Share, share_id)
    f = db.get(StoredFile, share.file_id) if share else None
    if share is None or f is None or f.is_deleted or user.id not in (share.owner_id, share.recipient_id):
        raise HTTPException(404, NOT_FOUND)

    if share.owner_id == user.id:
        recipient = db.get(User, share.recipient_id)
        share.revoked = True
        log_event(db, Action.SHARE_REVOKE, user=user, file=f, details={"recipient": recipient.email if recipient else None}, request=request)
        notifications.notify(db, share.recipient_id, notifications.SHARE_REVOKED, f"Your access to {f.original_name} was revoked", "The owner removed your access.", "/app/files/shared-with-me")
    else:
        # The row is deleted (not just flagged) so the file disappears for the recipient; the audit log keeps the record.
        log_event(db, Action.SHARE_REMOVED_BY_RECIPIENT, user=user, file=f, details={"owner_id": share.owner_id}, request=request)
        db.execute(delete(Share).where(Share.id == share.id))
    db.commit()
    return Response(status_code=204)
