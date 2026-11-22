"""Check your Supabase setup, one step at a time. Secrets are never printed.

    python -m scripts.check_supabase

Each line says OK, FAIL (with what to do) or skip (that part is not configured). Exit code 1 if anything failed.
"""
from __future__ import annotations

import secrets
import sys
from collections.abc import Callable

import httpx
from sqlalchemy import text

from app.config import get_settings
from app.core import supabase_auth
from app.database import Base, get_engine, init_engine
from app import models  # noqa: F401  (registers the tables)

SKIP = "skip"
failures = 0


def run(name: str, fn: Callable[[], str | tuple[str, str] | None]) -> None:
    """fn returns a detail string (OK), (SKIP, why) or raises AssertionError(hint) / another exception (FAIL)."""
    global failures
    try:
        out = fn()
    except AssertionError as exc:
        failures += 1
        print(f"[FAIL] {name}\n         -> {exc}")
        return
    except Exception as exc:  # noqa: BLE001
        failures += 1
        print(f"[FAIL] {name}\n         -> {type(exc).__name__}: {str(exc)[:300]}")
        return
    if isinstance(out, tuple) and out[0] == SKIP:
        print(f"[skip] {name}: {out[1]}")
    else:
        print(f"[ OK ] {name}" + (f": {out}" if out else ""))


def main() -> int:
    s = get_settings()
    uses_postgres = not s.is_sqlite
    print(f"Environment: {s.environment}  |  database: {'PostgreSQL' if uses_postgres else 'SQLite (local)'}  |  storage: {s.storage_backend}\n")

    def config() -> str:
        problems = []
        if len(s.jwt_secret) < 32:
            problems.append("JWT_SECRET must be at least 32 characters")
        if not s.rsa_key_passphrase:
            problems.append("RSA_KEY_PASSPHRASE is empty")
        if s.storage_backend == "supabase" and not (s.supabase_url and s.supabase_secret_key):
            problems.append("STORAGE_BACKEND=supabase needs SUPABASE_URL and SUPABASE_SECRET_KEY")
        assert not problems, "; ".join(problems)
        return f"SUPABASE_URL {'set' if s.supabase_url else 'empty'}, secret key {'set' if s.supabase_secret_key else 'empty'}, publishable key {'set' if s.supabase_publishable_key else 'empty'}"

    def rsa() -> str:
        from app.core.keys import get_key_wrapper

        w = get_key_wrapper()
        return f"key id {w.key_id}, wraps to {w.wrapped_size} bytes"

    init_engine(s.database_url)

    def connection() -> str:
        with get_engine().connect() as c:
            version = c.execute(text("select version()")).scalar() if uses_postgres else "SQLite"
        return str(version).split(",")[0][:60]

    def tables() -> tuple[str, str] | str:
        if not uses_postgres:
            return (SKIP, "local SQLite (tables are created automatically)")
        expected = set(Base.metadata.tables)
        with get_engine().connect() as c:
            rows = dict(c.execute(text("select tablename, rowsecurity from pg_tables where schemaname = 'public'")).all())
            has_col = c.execute(text("select 1 from information_schema.columns where table_schema='public' and table_name='users' and column_name='supabase_user_id'")).first()
        missing = expected - set(rows)
        assert not missing, f"missing tables {sorted(missing)}: run backend/sql/schema.sql in the Supabase SQL editor"
        open_tables = sorted(t for t in expected if not rows[t])
        assert not open_tables, f"row level security is OFF for {open_tables}: re-run backend/sql/schema.sql"
        assert has_col, "users.supabase_user_id is missing: re-run backend/sql/schema.sql (it is safe to run again)"
        return f"{len(expected)} tables, row level security on for all"

    def bucket() -> tuple[str, str] | str:
        if s.storage_backend != "supabase":
            return (SKIP, "STORAGE_BACKEND is not supabase")
        from supabase import create_client

        b = create_client(s.supabase_url, s.supabase_secret_key).storage.get_bucket(s.supabase_bucket)
        assert b.public is False, f"bucket '{s.supabase_bucket}' is PUBLIC: edit it in Storage and switch Public bucket off"
        limit = f"{b.file_size_limit // (1024 * 1024)} MB limit" if b.file_size_limit else "no size limit set"
        return f"'{b.name}' exists and is private ({limit})"

    def roundtrip() -> tuple[str, str] | str:
        if s.storage_backend != "supabase":
            return (SKIP, "STORAGE_BACKEND is not supabase")
        from app.core.storage import SupabaseStorage

        store = SupabaseStorage(s.supabase_url, s.supabase_secret_key, s.supabase_bucket)
        path, data = f"healthcheck/{secrets.token_hex(8)}.enc", secrets.token_bytes(64)
        store.write(path, data)
        try:
            assert store.read(path) == data, "downloaded bytes differ from what was uploaded"
        finally:
            store.delete(path)
        return "wrote, read back and deleted a test object"

    def google() -> tuple[str, str] | str:
        if not s.supabase_url:
            return (SKIP, "SUPABASE_URL is empty")
        if not s.supabase_publishable_key:
            return (SKIP, "SUPABASE_PUBLISHABLE_KEY is empty, so the Google button stays hidden")
        r = httpx.get(f"{s.supabase_url.rstrip('/')}/auth/v1/settings", headers={"apikey": s.supabase_publishable_key}, timeout=10)
        assert r.status_code == 200, f"Supabase Auth answered HTTP {r.status_code}: check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY"
        enabled = bool((r.json().get("external") or {}).get("google"))
        assert enabled, "the Google provider is not enabled: Supabase -> Authentication -> Providers -> Google"
        return "Google provider is enabled"

    run("Configuration", config)
    run("RSA key-encryption key loads", rsa)
    run("Database connection", connection)
    run("Tables and row level security", tables)
    run("Storage bucket is private", bucket)
    run("Storage write / read / delete", roundtrip)
    run("Google provider enabled in Supabase Auth", google)

    if s.google_login_enabled:
        print(f"\nAdd this URL to Supabase -> Authentication -> URL Configuration -> Redirect URLs:\n  {supabase_auth.callback_url()}")
        print(f"and this to Google Cloud -> your OAuth client -> Authorised redirect URIs:\n  {s.supabase_url.rstrip('/')}/auth/v1/callback")
    print("\nAll checks passed." if not failures else f"\n{failures} check(s) failed. Fix them in the order shown and run this again.")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
