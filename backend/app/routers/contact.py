"""Public contact form (spec §9, row 30)."""
from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import func, select

from app.core.audit import Action, log_event
from app.core.deps import DbSession
from app.core.netinfo import client_ip
from app.models import ContactMessage, utcnow
from app.schemas import CONTACT_SUBJECTS, ContactIn, DetailOut, field_error

router = APIRouter(prefix="/contact", tags=["contact"])

MAX_PER_HOUR = 5


@router.post("", status_code=201, response_model=DetailOut)
def send_contact(body: ContactIn, request: Request, db: DbSession) -> DetailOut:
    if body.website:  # honeypot filled in: a bot. Pretend it worked, store nothing.
        return DetailOut(detail="Message received")

    message = body.message.strip()
    if not 20 <= len(message) <= 2000:
        raise field_error("message", "Message must be 20–2000 characters")
    if body.subject not in CONTACT_SUBJECTS:
        raise field_error("subject", "Choose a subject")

    ip = client_ip(request)
    recent = db.scalar(
        select(func.count()).select_from(ContactMessage).where(ContactMessage.ip_address == ip, ContactMessage.created_at > utcnow() - timedelta(hours=1))
    ) or 0
    if recent >= MAX_PER_HOUR:  # counted in the database so it holds across workers and restarts
        raise HTTPException(429, "Too many messages, please try again later.", headers={"Retry-After": "3600"})

    db.add(ContactMessage(name=body.name, email=body.email, subject=body.subject, message=message, ip_address=ip))
    log_event(db, Action.CONTACT_MESSAGE, details={"subject": body.subject}, request=request)
    db.commit()
    return DetailOut(detail="Message received")
