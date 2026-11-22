"""Password hashing (Argon2id) and JWT access tokens."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException, status

from app.config import get_settings
from app.models import User

_hasher: PasswordHasher | None = None
_dummy_hash: str | None = None


def get_hasher() -> PasswordHasher:
    global _hasher
    if _hasher is None:
        s = get_settings()
        _hasher = PasswordHasher(time_cost=s.argon2_time_cost, memory_cost=s.argon2_memory_kib, parallelism=s.argon2_parallelism)
    return _hasher


def reset_hasher() -> None:
    global _hasher, _dummy_hash
    _hasher = None
    _dummy_hash = None


def hash_password(password: str) -> str:
    return get_hasher().hash(password)


def verify_password(encoded_hash: str, password: str) -> bool:
    try:
        return get_hasher().verify(encoded_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def burn_password_check(password: str) -> None:
    """Spend the same time as a real verification (used for unknown e-mails to hide whether the account exists)."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = hash_password(secrets.token_urlsafe(16))
    verify_password(_dummy_hash, password)


def needs_rehash(encoded_hash: str) -> bool:
    try:
        return get_hasher().check_needs_rehash(encoded_hash)
    except InvalidHashError:
        return False


# ----------------------------------------------------------------------------- password policy

MIN_PASSWORD = 10
MAX_PASSWORD = 128


def password_problem(password: str, email: str | None = None) -> str | None:
    """The first policy violation, or None. Policy: 10+ characters, letters and digits, not the e-mail."""
    if len(password) < MIN_PASSWORD:
        return f"Password must be at least {MIN_PASSWORD} characters"
    if len(password) > MAX_PASSWORD:
        return f"Password must be at most {MAX_PASSWORD} characters"
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "Use letters and numbers"
    if email and password.lower() == email.lower():
        return "Password must not be your email"
    return None


# ----------------------------------------------------------------------------- tokens


def password_stamp(user: User) -> int:
    """Changes every time the password changes; tokens carry it so a password change signs out every session."""
    return int(user.password_changed_at.timestamp() * 1000)


def create_access_token(user: User) -> tuple[str, int]:
    s = get_settings()
    now = datetime.now(timezone.utc)
    expires = now + timedelta(minutes=s.access_token_minutes)
    payload = {
        "sub": str(user.id),
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
        "pwd": password_stamp(user),
        "jti": secrets.token_hex(8),
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm), s.access_token_minutes * 60


def unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail, headers={"WWW-Authenticate": "Bearer"})


def decode_access_token(token: str) -> dict:
    s = get_settings()
    try:
        return jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm], options={"require": ["exp", "sub", "iat"]})
    except jwt.ExpiredSignatureError:
        raise unauthorized("Session expired") from None
    except jwt.InvalidTokenError:
        raise unauthorized("Invalid token") from None
