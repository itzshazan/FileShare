"""Activity log (spec §9, row 26)."""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, select

from app.core.audit import CATEGORIES, visible_to
from app.core.deps import CurrentUser, DbSession
from app.models import AuditLog, StoredFile, User, utcnow
from app.schemas import AuditEventOut, Page
from app.services.serializers import audit_out

router = APIRouter(prefix="/audit", tags=["audit"])

RANGES: dict[str, timedelta | None] = {"today": timedelta(days=1), "7d": timedelta(days=7), "30d": timedelta(days=30), "all": None}


def _bad(param: str, msg: str) -> HTTPException:
    return HTTPException(422, [{"loc": ["query", param], "msg": msg, "type": "value_error"}])


@router.get("", response_model=Page[AuditEventOut])
def list_audit(
    user: CurrentUser,
    db: DbSession,
    category: str = "all",
    type: str = "",
    range: str = "7d",
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
) -> Page[AuditEventOut]:
    """Events by me or on my files. `category` = all | sign-ins | files | alerts; `range` = today | 7d | 30d | all."""
    if category != "all" and category not in CATEGORIES:
        raise _bad("category", "Must be all, sign-ins, files or alerts")
    if range not in RANGES:
        raise _bad("range", "Must be today, 7d, 30d or all")

    where = [visible_to(user)]
    if category != "all":
        where.append(AuditLog.action.in_(CATEGORIES[category]))
    if type:
        where.append(AuditLog.action == type)
    if RANGES[range] is not None:
        where.append(AuditLog.created_at > utcnow() - RANGES[range])  # type: ignore[operator]

    total = db.scalar(select(func.count()).select_from(AuditLog).where(*where)) or 0
    rows = db.execute(
        select(AuditLog, User.email, StoredFile.original_name, StoredFile.is_deleted)
        .outerjoin(User, User.id == AuditLog.user_id)
        .outerjoin(StoredFile, StoredFile.id == AuditLog.file_id)
        .where(*where)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(page_size).offset((page - 1) * page_size)
    ).all()
    items = [
        audit_out(row, user, email, name, file_exists=name is not None and not deleted)
        for row, email, name, deleted in rows
    ]
    return Page[AuditEventOut](items=items, total=total, page=page, page_size=page_size)
