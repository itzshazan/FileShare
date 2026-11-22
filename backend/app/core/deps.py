"""Request dependencies: authentication."""
from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.security import decode_access_token, password_stamp, unauthorized
from app.database import get_db
from app.models import User

_bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> User:
    if creds is None:
        raise unauthorized()
    payload = decode_access_token(creds.credentials)
    try:
        user = db.get(User, int(payload["sub"]))
    except (ValueError, TypeError):
        raise unauthorized("Invalid token") from None
    if user is None or not user.is_active:
        raise unauthorized()
    # A password change/reset invalidates every token issued before it.
    if payload.get("pwd") != password_stamp(user):
        raise unauthorized("Session expired")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def parse_file_id(file_id: str) -> uuid.UUID:
    """Path parameter -> UUID; a malformed id is simply 'not found'."""
    try:
        return uuid.UUID(file_id)
    except ValueError:
        raise HTTPException(404, "File not found or you don’t have access") from None


FileId = Annotated[uuid.UUID, Depends(parse_file_id)]
