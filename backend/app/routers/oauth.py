"""Sign in with Google via Supabase Auth (see app/core/supabase_auth.py for how the flow works).

These are browser navigations (redirects), not JSON calls; errors go back to the frontend as /login?error=<code>.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.config import get_settings
from app.core import supabase_auth as sb
from app.core.audit import Action, log_event
from app.core.deps import DbSession
from app.core.ratelimit import by_ip, oauth_limiter
from app.models import User
from app.routers.auth import DEFAULT_PREFERENCES
from app.services.accounts import finish_login, unusable_password_hash

log = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"], dependencies=[Depends(by_ip(oauth_limiter))])


def _frontend(path: str) -> str:
    return get_settings().frontend_url.rstrip("/") + path


def _fail(code: str) -> RedirectResponse:
    """Back to the login page with an error code; the flow cookie is always cleared."""
    r = RedirectResponse(_frontend(f"/login?error={code}"), status_code=302)
    r.delete_cookie(sb.FLOW_COOKIE, path=sb.FLOW_COOKIE_PATH)
    return r


@router.get("/providers")
def providers() -> dict[str, bool]:
    """Which extra sign-in methods the frontend should offer."""
    return {"google": get_settings().google_login_enabled}


@router.get("/google/start")
def google_start(next: str = "") -> RedirectResponse:
    s = get_settings()
    if not s.google_login_enabled:
        return _fail("google_unavailable")
    verifier, challenge = sb.new_pkce()
    r = RedirectResponse(sb.authorize_url(challenge), status_code=302)
    r.set_cookie(
        sb.FLOW_COOKIE,
        sb.sign_flow_cookie(verifier, sb.safe_next(next)),
        max_age=sb.FLOW_MINUTES * 60,
        httponly=True,
        samesite="lax",  # sent on the top-level redirect back from Supabase, not on cross-site sub-requests
        secure=s.frontend_url.startswith("https://"),
        path=sb.FLOW_COOKIE_PATH,
    )
    return r


@router.get("/google/callback")
def google_callback(request: Request, db: DbSession, code: str = "", error: str = "") -> RedirectResponse:
    if error:  # the user pressed "Cancel" at Google, or Supabase refused
        return _fail("google_denied" if error == "access_denied" else "google_failed")
    cookie = request.cookies.get(sb.FLOW_COOKIE)
    if not code or not cookie:
        return _fail("google_failed")
    try:
        verifier, next_path = sb.read_flow_cookie(cookie)
        identity = sb.exchange_code(code, verifier)
    except sb.OAuthError as exc:
        return _fail(exc.code)
    if identity.provider != "google" or not identity.email_verified:
        return _fail("google_email_unverified")

    user = db.scalar(select(User).where(User.supabase_user_id == identity.supabase_id))
    if user is None:
        existing = db.scalar(select(User).where(User.email == identity.email))
        if existing is not None:
            # Never merge automatically: sign-up here does not verify e-mail, so a pre-registered account could be
            # an attacker's. The owner is told and can log in with the password (or use "Forgot password").
            log_event(
                db, Action.LOGIN_FAILED, user=existing, success=False, request=request,
                details={"reason": "Google sign-in refused: this e-mail already has a password account", "method": "google"},
            )
            db.commit()
            return _fail("google_email_exists")
        user = User(
            email=identity.email,
            full_name=identity.full_name,
            password_hash=unusable_password_hash(),
            supabase_user_id=identity.supabase_id,
            preferences=dict(DEFAULT_PREFERENCES),
        )
        db.add(user)
        try:
            db.flush()
        except IntegrityError:  # the same person completed two callbacks at once
            db.rollback()
            return _fail("google_failed")

    if not user.is_active:
        db.rollback()
        return _fail("account_disabled")
    if user.locked_until is not None and user.locked_until > datetime.now(timezone.utc):
        db.rollback()
        return _fail("account_locked")

    token, _expires = finish_login(db, request, user, method="google")
    # The token travels in the URL fragment, which browsers never send to any server; the frontend moves it
    # into storage and removes it from the address bar immediately.
    target = _frontend("/auth/callback") + (f"?next={quote(next_path, safe='/')}" if next_path else "") + f"#token={token}"
    r = RedirectResponse(target, status_code=302)
    r.delete_cookie(sb.FLOW_COOKIE, path=sb.FLOW_COOKIE_PATH)
    return r
