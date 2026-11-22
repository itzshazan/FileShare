"""Account and session endpoints (spec §9, rows 2-10)."""
from __future__ import annotations

import hashlib
import math
import secrets
from datetime import timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.core import notify as notifications
from app.core.audit import Action, log_event
from app.core.deps import CurrentUser, DbSession
from app.core.mailer import send_email
from app.core.ratelimit import by_ip, forgot_limiter, login_limiter, register_limiter, reset_limiter, sensitive_limiter
from app.core.security import (
    burn_password_check,
    create_access_token,
    hash_password,
    needs_rehash,
    password_problem,
    verify_password,
)
from app.models import PasswordResetToken, User, utcnow
from app.schemas import (
    ChangePasswordIn,
    DeleteAccountIn,
    DetailOut,
    ForgotPasswordIn,
    LoginIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    UpdateMeIn,
    UserOut,
    field_error,
)
from app.services.accounts import finish_login, has_password
from app.services.files import delete_account
from app.services.serializers import user_out

router = APIRouter(prefix="/auth", tags=["auth"])

DEFAULT_PREFERENCES = {"default_expiry": "7d", "notify_share_received": True, "notify_downloads": True, "notify_security": True}


@router.post("/register", status_code=201, response_model=UserOut, dependencies=[Depends(by_ip(register_limiter))])
def register(body: RegisterIn, db: DbSession) -> UserOut:
    if problem := password_problem(body.password, body.email):
        raise field_error("password", problem)
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise HTTPException(409, "Email already registered")
    user = User(email=body.email, full_name=body.full_name, password_hash=hash_password(body.password), preferences=dict(DEFAULT_PREFERENCES))
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # two simultaneous registrations of the same e-mail
        db.rollback()
        raise HTTPException(409, "Email already registered") from None
    return user_out(db, user)


@router.post("/login", response_model=TokenOut, dependencies=[Depends(by_ip(login_limiter))])
def login(body: LoginIn, request: Request, db: DbSession) -> TokenOut:
    s = get_settings()
    now = utcnow()
    user = db.scalar(select(User).where(User.email == body.email))

    if user is not None and user.locked_until is not None and user.locked_until > now:
        wait = math.ceil((user.locked_until - now).total_seconds())
        raise HTTPException(423, f"Account locked for {s.lockout_minutes} minutes after too many failed attempts.", headers={"Retry-After": str(wait)})

    if user is None or not user.is_active:
        burn_password_check(body.password)  # same cost as a real check: do not reveal whether the e-mail exists
        log_event(db, Action.LOGIN_FAILED, user=user, success=False, details={"reason": "Unknown email" if user is None else "Account disabled"}, request=request)
        db.commit()
        raise HTTPException(401, "Invalid email or password")

    if not verify_password(user.password_hash, body.password):
        user.failed_login_count += 1
        log_event(db, Action.LOGIN_FAILED, user=user, success=False, details={"reason": "Invalid password", "attempt": user.failed_login_count}, request=request)
        if user.failed_login_count >= s.max_failed_logins:
            user.locked_until = now + timedelta(minutes=s.lockout_minutes)
            user.failed_login_count = 0
            log_event(db, Action.ACCOUNT_LOCKED, user=user, success=False, details={"minutes": s.lockout_minutes}, request=request)
            notifications.notify(
                db, user.id, notifications.SECURITY_ALERT, "Your account was locked",
                f"Too many failed sign-in attempts. It unlocks automatically in {s.lockout_minutes} minutes.", "/app/activity/alerts",
            )
            db.commit()
            raise HTTPException(423, f"Account locked for {s.lockout_minutes} minutes after too many failed attempts.", headers={"Retry-After": str(s.lockout_minutes * 60)})
        db.commit()
        raise HTTPException(401, "Invalid email or password")

    if needs_rehash(user.password_hash):  # parameters were strengthened since this hash was made
        user.password_hash = hash_password(body.password)
    token, expires_in = finish_login(db, request, user, method="password")
    return TokenOut(access_token=token, expires_in=expires_in)


@router.post("/logout", response_model=DetailOut)
def logout(request: Request, user: CurrentUser, db: DbSession) -> DetailOut:
    # JWTs are stateless: this records the event; the client discards the token.
    log_event(db, Action.LOGOUT, user=user, request=request)
    db.commit()
    return DetailOut(detail="Logged out")


@router.post("/refresh", response_model=TokenOut)
def refresh(user: CurrentUser) -> TokenOut:
    token, expires_in = create_access_token(user)
    return TokenOut(access_token=token, expires_in=expires_in)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser, db: DbSession) -> UserOut:
    return user_out(db, user)


@router.patch("/me", response_model=UserOut)
def update_me(body: UpdateMeIn, user: CurrentUser, db: DbSession) -> UserOut:
    if body.full_name is not None:
        user.full_name = body.full_name
    if body.preferences is not None:
        prefs = dict(user.preferences or {})
        prefs.update(body.preferences.model_dump(exclude_none=True))
        user.preferences = prefs  # assign a new dict so the change is detected
    db.commit()
    return user_out(db, user)


@router.post("/change-password", response_model=DetailOut)
def change_password(body: ChangePasswordIn, request: Request, user: CurrentUser, db: DbSession) -> DetailOut:
    sensitive_limiter.check(f"user:{user.id}")
    if not has_password(user):
        raise HTTPException(400, "This account signs in with Google and has no password yet. Use “Forgot password” to set one.")
    if not verify_password(user.password_hash, body.current_password):
        raise HTTPException(400, "Current password is incorrect")
    if problem := password_problem(body.new_password, user.email):
        raise field_error("new_password", problem)
    if body.new_password == body.current_password:
        raise field_error("new_password", "Choose a different password")
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = utcnow()  # invalidates every token issued before now (other sessions)
    log_event(db, Action.PASSWORD_CHANGED, user=user, request=request)
    db.commit()
    return DetailOut(detail="Password updated")


@router.delete("/me", status_code=204)
def delete_me(body: DeleteAccountIn, request: Request, user: CurrentUser, db: DbSession) -> Response:
    sensitive_limiter.check(f"user:{user.id}")
    if body.confirm != "DELETE":
        raise field_error("confirm", "Type DELETE to confirm")
    # Google-only accounts have no password to confirm; the typed DELETE is their confirmation.
    if has_password(user) and not verify_password(user.password_hash, body.password):
        raise HTTPException(400, "Password is incorrect")
    delete_account(db, user, request=request)
    return Response(status_code=204)


# ----------------------------------------------------------------------------- password reset (optional feature)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


@router.post("/forgot-password", response_model=DetailOut, dependencies=[Depends(by_ip(forgot_limiter))])
def forgot_password(body: ForgotPasswordIn, background: BackgroundTasks, db: DbSession) -> DetailOut:
    s = get_settings()
    user = db.scalar(select(User).where(User.email == body.email, User.is_active.is_(True)))
    if user is not None:
        token = secrets.token_urlsafe(32)
        db.add(PasswordResetToken(user_id=user.id, token_hash=_token_hash(token), expires_at=utcnow() + timedelta(minutes=s.password_reset_minutes)))
        db.commit()
        link = f"{s.frontend_url.rstrip('/')}/reset-password?token={token}"
        background.add_task(
            send_email, user.email, "Reset your SecureShare password",
            f"Hi {user.full_name},\n\nUse this link to set a new password (valid for {s.password_reset_minutes} minutes, works once):\n{link}\n\n"
            "If you did not ask for this, you can ignore this e-mail.\n\n— SecureShare",
        )
    # Same answer whether or not the account exists (no account enumeration).
    return DetailOut(detail="If an account exists for that email, a reset link was sent.")


@router.post("/reset-password", response_model=DetailOut, dependencies=[Depends(by_ip(reset_limiter))])
def reset_password(body: ResetPasswordIn, request: Request, db: DbSession) -> DetailOut:
    now = utcnow()
    row = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == _token_hash(body.token)))
    if row is None or row.used_at is not None or row.expires_at <= now:
        raise HTTPException(400, "This reset link is invalid or has expired.")
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise HTTPException(400, "This reset link is invalid or has expired.")
    if problem := password_problem(body.new_password, user.email):
        raise field_error("new_password", problem)
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = now
    user.failed_login_count = 0
    user.locked_until = None
    # single use: burn this token and any other outstanding ones for the account
    db.execute(update(PasswordResetToken).where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None)).values(used_at=now))
    log_event(db, Action.PASSWORD_RESET, user=user, request=request)
    db.commit()
    return DetailOut(detail="Password reset")
