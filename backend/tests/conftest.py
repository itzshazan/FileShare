"""Shared test fixtures.

Every API test gets a fresh SQLite database, a fresh local storage directory and the
shared (session-scoped) RSA key pair, so tests never touch real data or the network.
"""
from __future__ import annotations

import os
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Make the tests independent of any developer .env: set test values before app modules read settings.
os.environ.setdefault("ENVIRONMENT", "test")

from app.crypto.key_wrap import KeyWrapper, generate_rsa_keypair, load_key_wrapper  # noqa: E402

PASSPHRASE = "test-passphrase-not-a-secret"


@pytest.fixture(scope="session")
def rsa_key_files(tmp_path_factory) -> tuple[Path, Path, str]:
    d = tmp_path_factory.mktemp("keys")
    private_pem, public_pem = generate_rsa_keypair(PASSPHRASE)
    private, public = d / "server_private.pem", d / "server_public.pem"
    private.write_bytes(private_pem)
    public.write_bytes(public_pem)
    return private, public, PASSPHRASE


@pytest.fixture(scope="session")
def wrapper(rsa_key_files) -> KeyWrapper:
    private, public, passphrase = rsa_key_files
    return load_key_wrapper(private, passphrase, "kek-test", public)


@pytest.fixture()
def settings_env(tmp_path, monkeypatch, rsa_key_files) -> Iterator[Path]:
    """Point the app at throw-away resources and clear every cache that holds settings."""
    private, public, passphrase = rsa_key_files
    values = {
        "ENVIRONMENT": "test",
        "DATABASE_URL": f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        "AUTO_CREATE_TABLES": "true",
        "STORAGE_BACKEND": "local",
        "LOCAL_STORAGE_DIR": str(tmp_path / "blobs"),
        "JWT_SECRET": "x" * 64,
        "RSA_PRIVATE_KEY_PATH": str(private),
        "RSA_PUBLIC_KEY_PATH": str(public),
        "RSA_KEY_PASSPHRASE": passphrase,
        "RSA_KEY_ID": "kek-test",
        "CIPHER_SUITE": "DES-CBC-HMAC-SHA256",
        "ARGON2_TIME_COST": "1",
        "ARGON2_MEMORY_KIB": "8192",
        "ARGON2_PARALLELISM": "1",
        "RATE_LIMIT_ENABLED": "false",
        "MAX_UPLOAD_MB": "1",
        "STORAGE_QUOTA_MB": "3",
        "FRONTEND_URL": "http://frontend.test",
        "EMAIL_BACKEND": "console",
        "TRUST_PROXY_HEADERS": "false",
    }
    pg_url = os.environ.get("TEST_DATABASE_URL")
    if pg_url:  # opt-in: run the whole suite against a real PostgreSQL, loaded from sql/schema.sql
        _load_schema_into_postgres(pg_url)
        values["DATABASE_URL"] = pg_url
        values["AUTO_CREATE_TABLES"] = "false"
    for k, v in values.items():
        monkeypatch.setenv(k, v)
    _reset_caches()
    yield tmp_path
    _reset_caches()


def _load_schema_into_postgres(url: str) -> None:
    """DROPS everything in the target database's public schema, then runs sql/schema.sql.

    Guarded: the database name must contain "test" so a real (Supabase) database is never wiped by accident.
    """
    from sqlalchemy.engine import make_url

    database = make_url(url).database or ""
    if "test" not in database.lower():
        pytest.exit(f"TEST_DATABASE_URL points at {database!r}; refusing to wipe it. Use a throw-away database whose name contains 'test'.", returncode=2)
    import psycopg

    schema = (Path(__file__).resolve().parent.parent / "sql" / "schema.sql").read_text(encoding="utf-8")
    with psycopg.connect(url.replace("postgresql+psycopg://", "postgresql://"), autocommit=True) as conn:
        conn.execute("drop schema if exists public cascade")
        conn.execute("create schema public")
        conn.execute(schema)


def _reset_caches() -> None:
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        from app.core import keys, ratelimit, security, storage, supabase_auth

        keys.reset_key_wrapper()
        security.reset_hasher()
        storage.reset_storage()
        ratelimit.reset_all()
        supabase_auth.set_transport(None)
    except ImportError:  # crypto-only test runs before the rest of the app exists
        pass


# ----------------------------------------------------------------------------- API fixtures

DEFAULT_PASSWORD = "CorrectHorse9"


@dataclass
class Account:
    id: int
    email: str
    name: str
    password: str
    token: str

    @property
    def h(self) -> dict[str, str]:
        return {"Authorization": f"Bearer {self.token}"}


@pytest.fixture()
def client(settings_env) -> Iterator[TestClient]:
    from app.main import create_app

    with TestClient(create_app()) as c:
        yield c


@pytest.fixture()
def blob_dir(settings_env) -> Path:
    return settings_env / "blobs"


@pytest.fixture()
def db(client) -> Iterator:
    from app.database import get_session_factory

    session = get_session_factory()()
    yield session
    session.close()


@pytest.fixture()
def signup(client) -> Callable[..., Account]:
    def _signup(email: str = "alice@example.com", name: str = "Alice Example", password: str = DEFAULT_PASSWORD) -> Account:
        r = client.post("/api/auth/register", json={"email": email, "full_name": name, "password": password})
        assert r.status_code == 201, r.text
        user_id = r.json()["id"]
        r = client.post("/api/auth/login", json={"email": email, "password": password})
        assert r.status_code == 200, r.text
        return Account(id=user_id, email=email, name=name, password=password, token=r.json()["access_token"])

    return _signup


@pytest.fixture()
def alice(signup) -> Account:
    return signup("alice@example.com", "Alice Example")


@pytest.fixture()
def bob(signup) -> Account:
    return signup("bob@example.com", "Bob Builder")


@pytest.fixture()
def carol(signup) -> Account:
    return signup("carol@example.com", "Carol Danvers")
