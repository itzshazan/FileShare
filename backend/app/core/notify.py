"""In-app notifications, honouring each user's notification preferences."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Notification, User

SHARE_RECEIVED = "SHARE_RECEIVED"
SHARE_UPDATED = "SHARE_UPDATED"
SHARE_REVOKED = "SHARE_REVOKED"
FILE_DOWNLOADED = "FILE_DOWNLOADED"
SECURITY_ALERT = "SECURITY_ALERT"

# preference key that switches each notification type off
_PREFERENCE = {
    SHARE_RECEIVED: "notify_share_received",
    SHARE_UPDATED: "notify_share_received",
    SHARE_REVOKED: "notify_share_received",
    FILE_DOWNLOADED: "notify_downloads",
    SECURITY_ALERT: "notify_security",
}


def notify(db: Session, user_id: int, type_: str, title: str, body: str | None = None, link: str | None = None) -> Notification | None:
    """Queue a notification (the caller commits). Returns None when the user has switched that type off."""
    user = db.get(User, user_id)
    if user is None:
        return None
    if (user.preferences or {}).get(_PREFERENCE.get(type_, ""), True) is False:
        return None
    row = Notification(user_id=user_id, type=type_, title=title[:160], body=body[:500] if body else None, link=link)
    db.add(row)
    return row
