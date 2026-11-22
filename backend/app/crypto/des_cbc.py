"""Single DES in CBC mode with PKCS#7 padding.

DES is implemented with ``cryptography``'s TripleDES using the 8-byte DES key repeated three
times (K1 = K2 = K3). Triple-DES in EDE order with identical keys collapses to one DES
encryption, E_k(D_k(E_k(x))) = E_k(x), so the result is exactly single DES. The test-suite
checks this against the classic textbook vector (key 133457799BBCDFF1).

DES has a 56-bit effective key and is used here for academic purposes only; the cipher-suite
layer (``suites.py``) lets the application switch to AES-256-GCM without touching other code.
"""
from __future__ import annotations

import os

from cryptography.hazmat.decrepit.ciphers.algorithms import TripleDES
from cryptography.hazmat.primitives.ciphers import Cipher, modes

BLOCK_SIZE = 8
KEY_SIZE = 8
IV_SIZE = 8


class PaddingError(ValueError):
    """The decrypted data does not end in valid PKCS#7 padding."""


# The 4 weak and 12 semi-weak DES keys (FIPS 74). Compared with the parity bits masked out.
_WEAK_KEYS = {
    bytes.fromhex(h)
    for h in (
        "0101010101010101", "FEFEFEFEFEFEFEFE", "E0E0E0E0F1F1F1F1", "1F1F1F1F0E0E0E0E",
        "011F011F010E010E", "1F011F010E010E01", "01E001E001F101F1", "E001E001F101F101",
        "01FE01FE01FE01FE", "FE01FE01FE01FE01", "1FE01FE00EF10EF1", "E01FE01FF10EF10E",
        "1FFE1FFE0EFE0EFE", "FE1FFE1FFE0EFE0E", "E0FEE0FEF1FEF1FE", "FEE0FEE0FEF1FEF1",
    )
}


def _mask_parity(key: bytes) -> bytes:
    return bytes(b & 0xFE for b in key)


_WEAK_MASKED = {_mask_parity(k) for k in _WEAK_KEYS}


def is_weak_key(key: bytes) -> bool:
    return _mask_parity(key) in _WEAK_MASKED


def generate_key() -> bytes:
    """A random 8-byte DES key that is not a weak or semi-weak key."""
    while True:
        key = os.urandom(KEY_SIZE)
        if not is_weak_key(key):
            return key


def generate_iv() -> bytes:
    return os.urandom(IV_SIZE)


def pkcs7_pad(data: bytes, block_size: int = BLOCK_SIZE) -> bytes:
    pad = block_size - (len(data) % block_size)
    return data + bytes([pad]) * pad


def pkcs7_unpad(data: bytes, block_size: int = BLOCK_SIZE) -> bytes:
    if not data or len(data) % block_size:
        raise PaddingError("Data length is not a multiple of the block size")
    pad = data[-1]
    if pad < 1 or pad > block_size or data[-pad:] != bytes([pad]) * pad:
        raise PaddingError("Invalid PKCS#7 padding")
    return data[:-pad]


def _cipher(key: bytes, iv: bytes) -> Cipher:
    if len(key) != KEY_SIZE:
        raise ValueError("DES key must be 8 bytes")
    if len(iv) != IV_SIZE:
        raise ValueError("DES IV must be 8 bytes")
    return Cipher(TripleDES(key * 3), modes.CBC(iv))


def encrypt(key: bytes, iv: bytes, plaintext: bytes) -> bytes:
    enc = _cipher(key, iv).encryptor()
    return enc.update(pkcs7_pad(plaintext)) + enc.finalize()


def decrypt(key: bytes, iv: bytes, ciphertext: bytes) -> bytes:
    if not ciphertext or len(ciphertext) % BLOCK_SIZE:
        raise PaddingError("Ciphertext length is not a multiple of the block size")
    dec = _cipher(key, iv).decryptor()
    return pkcs7_unpad(dec.update(ciphertext) + dec.finalize())


def ciphertext_length(plaintext_length: int) -> int:
    """PKCS#7 always adds 1..8 bytes, so the ciphertext is the next multiple of 8 above the plaintext."""
    return (plaintext_length // BLOCK_SIZE + 1) * BLOCK_SIZE
