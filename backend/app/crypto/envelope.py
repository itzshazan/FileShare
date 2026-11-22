"""Hybrid encryption envelope: SHA-256 fingerprint + cipher suite + RSA-wrapped keys.

Upload:   fingerprint -> seal (encrypt + MAC) -> wrap keys with RSA.
Download: unwrap keys -> verify MAC (before decrypting) -> decrypt -> compare fingerprint.
"""
from __future__ import annotations

import hashlib
import hmac
from dataclasses import dataclass

from app.crypto.key_wrap import KeyUnwrapError, KeyWrapper
from app.crypto.suites import CipherSuite, IntegrityError, get_suite


class KeyMismatchError(Exception):
    """The file was wrapped with a different key-encryption key than the one loaded (configuration error)."""


@dataclass(frozen=True, slots=True)
class EncryptedFile:
    ciphertext: bytes
    iv: bytes
    tag: bytes
    wrapped_key: bytes
    suite: str
    kek_id: str
    sha256_hex: str


def fingerprint(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def encrypt_file(plaintext: bytes, *, suite: CipherSuite, wrapper: KeyWrapper) -> EncryptedFile:
    digest = fingerprint(plaintext)
    sealed = suite.seal(plaintext)
    return EncryptedFile(
        ciphertext=sealed.ciphertext,
        iv=sealed.iv,
        tag=sealed.tag,
        wrapped_key=wrapper.wrap(sealed.key_material),
        suite=suite.name,
        kek_id=wrapper.key_id,
        sha256_hex=digest,
    )


def decrypt_file(
    *,
    ciphertext: bytes,
    iv: bytes,
    tag: bytes,
    wrapped_key: bytes,
    suite_name: str,
    kek_id: str,
    sha256_hex: str,
    wrapper: KeyWrapper,
) -> bytes:
    suite = get_suite(suite_name)
    if kek_id != wrapper.key_id:
        raise KeyMismatchError(f"File was protected with key {kek_id!r} but {wrapper.key_id!r} is loaded")
    try:
        key_material = wrapper.unwrap(wrapped_key)
    except KeyUnwrapError as exc:
        raise IntegrityError("Wrapped key was modified") from exc
    plaintext = suite.open(ciphertext=ciphertext, iv=iv, tag=tag, key_material=key_material)
    if not hmac.compare_digest(fingerprint(plaintext), sha256_hex):
        raise IntegrityError("SHA-256 fingerprint mismatch")
    return plaintext
