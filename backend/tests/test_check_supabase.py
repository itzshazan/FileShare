"""The setup checker must work with the local configuration and must never print secrets."""
from __future__ import annotations

from scripts import check_supabase


def test_checker_passes_on_a_local_setup_and_prints_no_secrets(settings_env, capsys):
    check_supabase.failures = 0
    assert check_supabase.main() == 0
    out = capsys.readouterr().out
    assert "[ OK ] Database connection" in out and "[skip] Storage bucket is private" in out and "[skip] Google provider" in out
    assert "x" * 64 not in out and "test-passphrase-not-a-secret" not in out  # JWT secret / RSA passphrase


def test_checker_explains_a_misconfiguration(settings_env, monkeypatch, capsys):
    from app.config import get_settings

    monkeypatch.setenv("STORAGE_BACKEND", "supabase")
    get_settings.cache_clear()
    check_supabase.failures = 0
    assert check_supabase.main() == 1
    assert "STORAGE_BACKEND=supabase needs SUPABASE_URL and SUPABASE_SECRET_KEY" in capsys.readouterr().out
