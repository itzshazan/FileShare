"""Application settings, read from environment variables or ``backend/.env``."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent

DEFAULT_EXTENSIONS = ".pdf,.txt,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.zip,.csv"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    # --- general ---
    environment: Literal["development", "production", "test"] = "development"
    log_level: str = "INFO"

    # --- database ---
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'secureshare.db').as_posix()}"
    # Create tables from the models on startup. For local SQLite only; Supabase uses sql/schema.sql.
    auto_create_tables: bool = False

    # --- file storage (ciphertext only) ---
    storage_backend: Literal["local", "supabase"] = "local"
    local_storage_dir: Path = BACKEND_DIR / "storage_data"
    supabase_url: str = ""
    supabase_secret_key: str = ""
    # Public ("publishable") key: used server-side for the Google sign-in code exchange. Never needs to reach the browser.
    supabase_publishable_key: str = ""
    supabase_bucket: str = "encrypted-files"

    # --- auth ---
    jwt_secret: str = ""
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 30
    max_failed_logins: int = 5
    lockout_minutes: int = 15
    password_reset_minutes: int = 30
    argon2_time_cost: int = 3
    argon2_memory_kib: int = 65536
    argon2_parallelism: int = 4

    # --- RSA key-encryption key ---
    rsa_private_key_path: Path = BACKEND_DIR / "keys" / "server_private.pem"
    rsa_public_key_path: Path = BACKEND_DIR / "keys" / "server_public.pem"
    rsa_key_passphrase: str = ""
    rsa_key_id: str = "kek-2026-01"
    cipher_suite: str = "DES-CBC-HMAC-SHA256"

    # --- limits ---
    max_upload_mb: int = 25
    storage_quota_mb: int = 500
    allowed_extensions: str = DEFAULT_EXTENSIONS
    rate_limit_enabled: bool = True

    # --- web ---
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = "http://localhost:5173"
    # Trust X-Forwarded-For for the client IP. Enable only behind a proxy you control (Render, Vercel).
    trust_proxy_headers: bool = False

    # --- e-mail (password reset) ---
    email_backend: Literal["console", "resend"] = "console"
    resend_api_key: str = ""
    email_from: str = "SecureShare <onboarding@resend.dev>"

    @field_validator("database_url")
    @classmethod
    def _normalise_database_url(cls, v: str) -> str:
        # Supabase shows "postgresql://..."; SQLAlchemy needs the psycopg 3 driver name.
        for prefix in ("postgresql://", "postgres://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @field_validator("rsa_private_key_path", "rsa_public_key_path", "local_storage_dir")
    @classmethod
    def _resolve_relative(cls, v: Path) -> Path:
        return v if v.is_absolute() else (BACKEND_DIR / v).resolve()

    # ---- derived values ----
    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    @property
    def google_login_enabled(self) -> bool:
        """"Continue with Google" is offered only when Supabase Auth is configured."""
        return bool(self.supabase_url and self.supabase_publishable_key)

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def storage_quota_bytes(self) -> int:
        return self.storage_quota_mb * 1024 * 1024

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def allowed_extension_set(self) -> frozenset[str]:
        return frozenset(e.strip().lower() for e in self.allowed_extensions.split(",") if e.strip())

    def validate_for_runtime(self) -> None:
        """Fail fast on unsafe or incomplete configuration (called at startup)."""
        problems: list[str] = []
        if len(self.jwt_secret) < 32:
            problems.append("JWT_SECRET must be at least 32 characters (python -c \"import secrets;print(secrets.token_urlsafe(64))\")")
        if not self.rsa_key_passphrase:
            problems.append("RSA_KEY_PASSPHRASE must be set")
        if self.storage_backend == "supabase" and not (self.supabase_url and self.supabase_secret_key):
            problems.append("STORAGE_BACKEND=supabase needs SUPABASE_URL and SUPABASE_SECRET_KEY")
        if self.email_backend == "resend" and not self.resend_api_key:
            problems.append("EMAIL_BACKEND=resend needs RESEND_API_KEY")
        if self.cipher_suite not in ("DES-CBC-HMAC-SHA256", "AES-256-GCM"):
            problems.append(f"Unknown CIPHER_SUITE {self.cipher_suite!r}")
        if problems:
            raise RuntimeError("Invalid configuration:\n  - " + "\n  - ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
