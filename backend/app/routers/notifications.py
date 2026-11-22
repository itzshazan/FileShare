"""In-app notifications (spec §9, rows 27-29)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import func, select, update

from app.core.deps import CurrentUser, DbSession
from app.models import Notification
from app.schemas import NotificationOut, Page, UnreadCountOut
from app.services.serializers import notification_out

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=Page[NotificationOut])
def list_notifications(
    user: CurrentUser,
    db: DbSession,
    unread: bool = False,
    limit: int | None = Query(None, ge=1, le=100),
    page: int = Query(1, ge=1),
) -> Page[NotificationOut]:
    page_size = limit or 20
    where = [Notification.user_id == user.id]
    if unread:
        where.append(Notification.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(Notification).where(*where)) or 0
    rows = db.scalars(select(Notification).where(*where).order_by(Notification.created_at.desc(), Notification.id.desc()).limit(page_size).offset((page - 1) * page_size)).all()
    return Page[NotificationOut](items=[notification_out(n) for n in rows], total=total, page=page, page_size=page_size)


@router.get("/unread-count", response_model=UnreadCountOut)
def unread_count(user: CurrentUser, db: DbSession) -> UnreadCountOut:
    count = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False)))
    return UnreadCountOut(count=count or 0)


@router.post("/read-all", status_code=204)
def read_all(user: CurrentUser, db: DbSession) -> Response:
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False)).values(is_read=True))
    db.commit()
    return Response(status_code=204)


def _set_read(db: DbSession, user: CurrentUser, notification_id: int, value: bool) -> Response:
    n = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id))
    if n is None:
        raise HTTPException(404, "Notification not found")
    n.is_read = value
    db.commit()
    return Response(status_code=204)


@router.post("/{notification_id}/read", status_code=204)
def mark_read(notification_id: int, user: CurrentUser, db: DbSession) -> Response:
    return _set_read(db, user, notification_id, True)


@router.post("/{notification_id}/unread", status_code=204)
def mark_unread(notification_id: int, user: CurrentUser, db: DbSession) -> Response:
    return _set_read(db, user, notification_id, False)
