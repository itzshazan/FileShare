"""Everything the dashboard needs in one call (spec §9, row 11)."""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter
from sqlalchemy import func, select

from app.config import get_settings
from app.core.audit import ALERT_ACTIONS, Action, visible_to
from app.core.deps import CurrentUser, DbSession
from app.models import AuditLog, Notification, Share, StoredFile, utcnow
from app.schemas import DashboardAlerts, DashboardOut, DashboardStats, DashboardUser
from app.services.serializers import file_outs
from app.services.shares import active_clause

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardOut)
def summary(user: CurrentUser, db: DbSession) -> DashboardOut:
    now = utcnow()
    mine = [StoredFile.owner_id == user.id, StoredFile.is_deleted.is_(False)]
    my_files, used = db.execute(select(func.count(), func.coalesce(func.sum(StoredFile.size_bytes), 0)).where(*mine)).one()

    shared_by_me = db.scalar(
        select(func.count()).select_from(Share).join(StoredFile, StoredFile.id == Share.file_id)
        .where(Share.owner_id == user.id, active_clause(now), StoredFile.is_deleted.is_(False))
    ) or 0
    incoming = [Share.recipient_id == user.id, active_clause(now), StoredFile.is_deleted.is_(False)]
    shared_with_me = db.scalar(select(func.count()).select_from(Share).join(StoredFile, StoredFile.id == Share.file_id).where(*incoming)) or 0
    unread = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))) or 0

    recent = db.scalars(select(StoredFile).where(*mine).order_by(StoredFile.created_at.desc(), StoredFile.id).limit(5)).all()
    recent_in = db.execute(
        select(StoredFile, Share).join(Share, Share.file_id == StoredFile.id).where(*incoming).order_by(Share.created_at.desc(), Share.id.desc()).limit(5)
    ).all()

    visible = visible_to(user)
    counts = dict(
        db.execute(
            select(AuditLog.action, func.count()).where(visible, AuditLog.action.in_(ALERT_ACTIONS), AuditLog.created_at > now - timedelta(days=7)).group_by(AuditLog.action)
        ).all()
    )
    alerts_24h = db.scalar(select(func.count()).select_from(AuditLog).where(visible, AuditLog.action.in_(ALERT_ACTIONS), AuditLog.created_at > now - timedelta(days=1))) or 0

    prev = user.prev_login_at
    return DashboardOut(
        user=DashboardUser(full_name=user.full_name, last_login_at=prev, last_login_ip=user.prev_login_ip if prev else None),
        stats=DashboardStats(
            my_files=my_files,
            storage_used_bytes=int(used),
            storage_quota_bytes=get_settings().storage_quota_bytes,
            shared_by_me_active=shared_by_me,
            shared_with_me_active=shared_with_me,
            unread_notifications=unread,
        ),
        recent_files=file_outs(db, user, recent),
        recent_shared_with_me=file_outs(db, user, [f for f, _ in recent_in], {f.id: s for f, s in recent_in}),
        alerts_7d=DashboardAlerts(
            LOGIN_FAILED=counts.get(Action.LOGIN_FAILED, 0),
            ACCESS_DENIED=counts.get(Action.ACCESS_DENIED, 0),
            ACCESS_EXPIRED=counts.get(Action.ACCESS_EXPIRED, 0),
            INTEGRITY_FAILURE=counts.get(Action.INTEGRITY_FAILURE, 0),
        ),
        alerts_24h=alerts_24h,
        password_changed_at=user.password_changed_at,
    )
