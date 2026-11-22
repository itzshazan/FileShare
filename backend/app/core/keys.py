"""Process-wide access to the RSA key-encryption key."""
from __future__ import annotations

import logging

from app.config import Settings, get_settings
from app.crypto.key_wrap import KeyLoadError, KeyWrapper, generate_rsa_keypair, load_key_wrapper

log = logging.getLogger(__name__)

_wrapper: KeyWrapper | None = None


def ensure_dev_keys(settings: Settings) -> None:
    """In development only: create a key pair on first run so `uvicorn` works out of the box."""
    if settings.environment != "development" or settings.rsa_private_key_path.exists():
        return
    log.warning("RSA key not found: generating a DEVELOPMENT key pair at %s", settings.rsa_private_key_path)
    private_pem, public_pem = generate_rsa_keypair(settings.rsa_key_passphrase)
    settings.rsa_private_key_path.parent.mkdir(parents=True, exist_ok=True)
    settings.rsa_private_key_path.write_bytes(private_pem)
    settings.rsa_public_key_path.write_bytes(public_pem)


def get_key_wrapper() -> KeyWrapper:
    global _wrapper
    if _wrapper is None:
        s = get_settings()
        _wrapper = load_key_wrapper(s.rsa_private_key_path, s.rsa_key_passphrase, s.rsa_key_id, s.rsa_public_key_path)
    return _wrapper


def reset_key_wrapper() -> None:
    global _wrapper
    _wrapper = None


__all__ = ["KeyLoadError", "ensure_dev_keys", "get_key_wrapper", "reset_key_wrapper"]
