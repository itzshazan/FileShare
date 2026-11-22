"""Account helpers shared by password login and Google sign-in."""
from __future__ import annotations

import secrets

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.audit import Action, log_event
from app.core.netinfo import client_ip
from app.core.security import create_access_token
from app.models import User, utcnow

# Accounts created through Google have no password. Their hash starts with "!" so it can never verify
# (Argon2 hashes start with "$argon2"), until the user sets a password with "Forgot password".
UNUSABLE_PREFIX = "!"


def unusable_password_hash() -> str:
    return UNUSABLE_PREFIX + secrets.token_hex(32)


def has_password(user: User) -> bool:
    return not user.password_hash.startswith(UNUSABLE_PREFIX)


def finish_login(db: Session, request: Request | None, user: User, *, method: str = "password") -> tuple[str, int]:
    """Record a successful sign-in (counters, previous-login bookkeeping, audit) and issue the session token.

    Commits. `method` is "password" or "google".
    """
    user.failed_login_count = 0
    user.locked_until = None
    user.prev_login_at, user.prev_login_ip = user.last_login_at, user.last_login_ip
    user.last_login_at, user.last_login_ip = utcnow(), client_ip(request)
    log_event(db, Action.LOGIN_SUCCESS, user=user, details={"method": method}, request=request)
    token = create_access_token(user)
    db.commit()
    return token
