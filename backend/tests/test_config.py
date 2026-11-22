"""Configuration parsing and start-up safety checks."""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import BACKEND_DIR, Settings, get_settings
from app.crypto.key_wrap import KeyLoadError
from app.main import create_app


def settings(**kw) -> Settings:
    return Settings(_env_file=None, **kw)


def test_supabase_connection_strings_are_converted_for_psycopg():
    for url in ("postgresql://postgres.ref:pw@aws-0.pooler.supabase.com:5432/postgres?sslmode=require", "postgres://u:p@h:5432/db"):
        assert settings(database_url=url).database_url.startswith("postgresql+psycopg://")
    explicit = "postgresql+psycopg://u:p@h/db"
    assert settings(database_url=explicit).database_url == explicit
    assert settings(database_url="sqlite:///x.db").is_sqlite


def test_relative_paths_resolve_against_the_backend_directory_not_the_cwd():
    s = settings(rsa_private_key_path=Path("keys/a.pem"), local_storage_dir=Path("blobs"))
    assert s.rsa_private_key_path == (BACKEND_DIR / "keys" / "a.pem").resolve()
    assert s.local_storage_dir == (BACKEND_DIR / "blobs").resolve()


def test_derived_values():
    s = settings(max_upload_mb=25, storage_quota_mb=500, cors_origins="http://a.test/, http://b.test ,", allowed_extensions=" .PDF,.txt ,")
    assert s.max_upload_bytes == 25 * 1024 * 1024 and s.storage_quota_bytes == 500 * 1024 * 1024
    assert s.cors_origin_list == ["http://a.test", "http://b.test"]
    assert s.allowed_extension_set == {".pdf", ".txt"}


@pytest.mark.parametrize(
    "overrides, expected",
    [
        ({"jwt_secret": "short"}, "JWT_SECRET"),
        ({"rsa_key_passphrase": ""}, "RSA_KEY_PASSPHRASE"),
        ({"storage_backend": "supabase"}, "SUPABASE_URL"),
        ({"email_backend": "resend"}, "RESEND_API_KEY"),
        ({"cipher_suite": "ROT13"}, "CIPHER_SUITE"),
    ],
)
def test_unsafe_configuration_is_refused_at_startup(overrides, expected):
    good = dict(jwt_secret="x" * 40, rsa_key_passphrase="pw")
    with pytest.raises(RuntimeError, match=expected):
        settings(**{**good, **overrides}).validate_for_runtime()
    settings(**good).validate_for_runtime()  # and the good baseline passes


def test_the_app_refuses_to_start_with_a_wrong_key_passphrase(settings_env, monkeypatch):
    monkeypatch.setenv("RSA_KEY_PASSPHRASE", "not-the-passphrase")
    get_settings.cache_clear()
    with pytest.raises(KeyLoadError, match="(?i)passphrase"):
        with TestClient(create_app()):
            pass


def test_the_app_refuses_to_start_without_a_key_in_test_mode(settings_env, monkeypatch):
    monkeypatch.setenv("RSA_PRIVATE_KEY_PATH", str(settings_env / "nowhere.pem"))
    get_settings.cache_clear()
    with pytest.raises(KeyLoadError, match="not found"):
        with TestClient(create_app()):
            pass


def test_production_hides_the_api_docs(settings_env, monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    get_settings.cache_clear()
    with TestClient(create_app()) as c:
        assert c.get("/api/docs").status_code == 404 and c.get("/api/openapi.json").status_code == 404
        assert c.get("/health").status_code == 200
