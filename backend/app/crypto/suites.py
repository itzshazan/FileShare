"""Cipher-suite layer.

Every stored file records the suite that protected it, so new uploads can move from
DES-CBC-HMAC-SHA256 to AES-256-GCM by changing ``CIPHER_SUITE`` while old files keep decrypting.

A suite turns plaintext into (ciphertext, iv, tag, key_material) and back. The ``key_material``
is what gets wrapped with RSA; it never touches the database in clear.
"""
from __future__ import annotations

import hashlib
import hmac
import os
from abc import ABC, abstractmethod
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.crypto import des_cbc


class IntegrityError(Exception):
    """Stored data failed verification (bad tag, padding, wrapped key or fingerprint)."""


class UnknownSuiteError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class SealedData:
    ciphertext: bytes
    iv: bytes
    tag: bytes
    key_material: bytes


class CipherSuite(ABC):
    name: str

    @abstractmethod
    def seal(self, plaintext: bytes) -> SealedData: ...

    @abstractmethod
    def open(self, *, ciphertext: bytes, iv: bytes, tag: bytes, key_material: bytes) -> bytes:
        """Verify integrity first, then decrypt. Raises IntegrityError on any failure."""

    @abstractmethod
    def ciphertext_length(self, plaintext_length: int) -> int: ...


class DesCbcHmacSha256(CipherSuite):
    """DES-CBC (PKCS#7) with encrypt-then-MAC: tag = HMAC-SHA-256(mac_key, IV || ciphertext)."""

    name = "DES-CBC-HMAC-SHA256"
    MAC_KEY_SIZE = 32

    def seal(self, plaintext: bytes) -> SealedData:
        des_key = des_cbc.generate_key()
        mac_key = os.urandom(self.MAC_KEY_SIZE)
        iv = des_cbc.generate_iv()
        ciphertext = des_cbc.encrypt(des_key, iv, plaintext)
        tag = hmac.new(mac_key, iv + ciphertext, hashlib.sha256).digest()
        return SealedData(ciphertext, iv, tag, des_key + mac_key)

    def open(self, *, ciphertext: bytes, iv: bytes, tag: bytes, key_material: bytes) -> bytes:
        if len(key_material) != des_cbc.KEY_SIZE + self.MAC_KEY_SIZE:
            raise IntegrityError("Malformed key material")
        des_key, mac_key = key_material[: des_cbc.KEY_SIZE], key_material[des_cbc.KEY_SIZE :]
        expected = hmac.new(mac_key, iv + ciphertext, hashlib.sha256).digest()
        # The MAC is checked BEFORE any decryption happens, in constant time.
        if not hmac.compare_digest(expected, tag):
            raise IntegrityError("HMAC mismatch")
        try:
            return des_cbc.decrypt(des_key, iv, ciphertext)
        except ValueError as exc:  # PaddingError or bad IV length
            raise IntegrityError("Invalid padding") from exc

    def ciphertext_length(self, plaintext_length: int) -> int:
        return des_cbc.ciphertext_length(plaintext_length)


class Aes256Gcm(CipherSuite):
    """AES-256-GCM. The 16-byte GCM tag is stored in the tag column; it is verified before any plaintext is returned."""

    name = "AES-256-GCM"
    KEY_SIZE = 32
    IV_SIZE = 12
    TAG_SIZE = 16

    def seal(self, plaintext: bytes) -> SealedData:
        key = AESGCM.generate_key(bit_length=256)
        iv = os.urandom(self.IV_SIZE)
        sealed = AESGCM(key).encrypt(iv, plaintext, None)
        return SealedData(sealed[: -self.TAG_SIZE], iv, sealed[-self.TAG_SIZE :], key)

    def open(self, *, ciphertext: bytes, iv: bytes, tag: bytes, key_material: bytes) -> bytes:
        if len(key_material) != self.KEY_SIZE or len(iv) != self.IV_SIZE or len(tag) != self.TAG_SIZE:
            raise IntegrityError("Malformed key material")
        try:
            return AESGCM(key_material).decrypt(iv, ciphertext + tag, None)
        except InvalidTag as exc:
            raise IntegrityError("GCM tag mismatch") from exc

    def ciphertext_length(self, plaintext_length: int) -> int:
        return plaintext_length


SUITES: dict[str, CipherSuite] = {s.name: s for s in (DesCbcHmacSha256(), Aes256Gcm())}


def get_suite(name: str) -> CipherSuite:
    try:
        return SUITES[name]
    except KeyError:
        raise UnknownSuiteError(f"Unknown cipher suite: {name}") from None
