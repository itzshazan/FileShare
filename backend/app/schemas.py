"""Request and response models. Response shapes match ``frontend/src/api/types.ts``."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Annotated, Any, Generic, Literal, TypeVar

from fastapi import HTTPException
from pydantic import AfterValidator, BaseModel, ConfigDict, Field

T = TypeVar("T")

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def _clean_email(v: str) -> str:
    v = v.strip().lower()
    if len(v) > 255 or not EMAIL_RE.match(v):
        raise ValueError("Enter a valid email address")
    return v


def _clean_name(v: str) -> str:
    v = " ".join(v.split())
    if not 2 <= len(v) <= 120:
        raise ValueError("Name must be 2–120 characters")
    return v


def _aware(v: datetime | None) -> datetime | None:
    if v is not None and v.tzinfo is None:
        return v.replace(tzinfo=timezone.utc)
    return v


Email = Annotated[str, AfterValidator(_clean_email)]
PersonName = Annotated[str, AfterValidator(_clean_name)]
AwareDatetime = Annotated[datetime, AfterValidator(_aware)]


def field_error(field: str, message: str, status_code: int = 422) -> HTTPException:
    """A 422 in FastAPI's validation-error shape, so the frontend can attach it to the right input."""
    return HTTPException(status_code, [{"loc": ["body", field], "msg": message, "type": "value_error"}])


Permission = Literal["view", "download"]
ShareStatus = Literal["active", "expired", "revoked"]


# ----------------------------------------------------------------------------- requests


class RegisterIn(BaseModel):
    full_name: PersonName
    email: Email
    password: str = Field(max_length=256)


class LoginIn(BaseModel):
    email: Email
    password: str = Field(min_length=1, max_length=256)


class PreferencesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    default_expiry: Literal["never", "1d", "7d"] | None = None
    notify_share_received: bool | None = None
    notify_downloads: bool | None = None
    notify_security: bool | None = None


class UpdateMeIn(BaseModel):
    full_name: PersonName | None = None
    preferences: PreferencesIn | None = None


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(max_length=256)


class DeleteAccountIn(BaseModel):
    password: str = Field(default="", max_length=256)  # not needed for accounts that have no password (Google sign-in)
    confirm: str


class ForgotPasswordIn(BaseModel):
    email: Email


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=8, max_length=200)
    new_password: str = Field(max_length=256)


class RenameIn(BaseModel):
    original_name: str = Field(min_length=1, max_length=255)


class ShareCreateIn(BaseModel):
    recipient_email: Email
    permission: Permission
    expires_at: AwareDatetime | None = None


class ShareUpdateIn(BaseModel):
    permission: Permission | None = None
    expires_at: AwareDatetime | None = None  # explicit null means "never"
    revoked: bool | None = None


CONTACT_SUBJECTS = ("General question", "Bug report", "Project feedback", "Other")


class ContactIn(BaseModel):
    name: PersonName
    email: Email
    subject: str
    message: str = Field(max_length=5000)
    website: str = Field(default="", max_length=500)  # honeypot: real users leave it empty


# ----------------------------------------------------------------------------- responses


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    preferences: dict[str, Any]
    last_login_at: datetime | None  # the PREVIOUS sign-in (the current one is "now")
    last_login_ip: str | None
    failed_attempts_since_login: int
    has_password: bool  # false for Google-only accounts
    google_linked: bool
    password_changed_at: datetime | None
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int


class DetailOut(BaseModel):
    detail: str


class FileOut(BaseModel):
    id: str
    original_name: str
    content_type: str
    size_bytes: int
    created_at: datetime
    owner_email: str
    owner_name: str
    permission: Literal["owner", "view", "download"]
    share_count: int
    shared_with_preview: list[str]
    sha256: str
    # recipient-only
    share_id: int | None = None
    expires_at: datetime | None = None
    shared_at: datetime | None = None


class CryptoInfoOut(BaseModel):
    cipher_suite: str
    iv_hex: str
    hmac_tag_hex: str
    wrapped_key_size: int
    key_id: str
    ciphertext_size: int
    plaintext_size: int
    storage: str


class ShareOut(BaseModel):
    id: int
    file_id: str
    file_name: str
    recipient_email: str
    recipient_name: str
    permission: Permission
    expires_at: datetime | None
    revoked: bool
    status: ShareStatus
    created_at: datetime


class AuditEventOut(BaseModel):
    id: int
    action: str
    success: bool
    actor_email: str | None
    is_me: bool
    file_id: str | None
    file_name: str | None
    ip: str
    user_agent: str
    device: str
    details: dict[str, Any]
    created_at: datetime


class NotificationOut(BaseModel):
    id: int
    type: str
    title: str
    body: str
    link: str
    read: bool
    created_at: datetime


class UnreadCountOut(BaseModel):
    count: int


class DashboardUser(BaseModel):
    full_name: str
    last_login_at: datetime | None
    last_login_ip: str | None


class DashboardStats(BaseModel):
    my_files: int
    storage_used_bytes: int
    storage_quota_bytes: int
    shared_by_me_active: int
    shared_with_me_active: int
    unread_notifications: int


class DashboardAlerts(BaseModel):
    LOGIN_FAILED: int
    ACCESS_DENIED: int
    ACCESS_EXPIRED: int
    INTEGRITY_FAILURE: int


class DashboardOut(BaseModel):
    user: DashboardUser
    stats: DashboardStats
    recent_files: list[FileOut]
    recent_shared_with_me: list[FileOut]
    alerts_7d: DashboardAlerts
    alerts_24h: int
    password_changed_at: datetime | None
