"""RSA-OAEP key wrapping with the server's key-encryption key (KEK).

The private key lives outside the database (a passphrase-encrypted PEM file, a Render secret
file in production), so a leaked database alone never exposes file keys.
"""
from __future__ import annotations

from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa


class KeyLoadError(Exception):
    pass


class KeyUnwrapError(Exception):
    pass


def _oaep() -> padding.OAEP:
    return padding.OAEP(mgf=padding.MGF1(algorithm=hashes.SHA256()), algorithm=hashes.SHA256(), label=None)


class KeyWrapper:
    def __init__(self, private_key: rsa.RSAPrivateKey, key_id: str) -> None:
        if private_key.key_size < 2048:
            raise KeyLoadError("RSA key must be at least 2048 bits")
        self._private = private_key
        self._public = private_key.public_key()
        self.key_id = key_id

    @property
    def wrapped_size(self) -> int:
        return self._private.key_size // 8

    def wrap(self, key_material: bytes) -> bytes:
        return self._public.encrypt(key_material, _oaep())

    def unwrap(self, wrapped: bytes) -> bytes:
        try:
            return self._private.decrypt(wrapped, _oaep())
        except ValueError as exc:  # OAEP decoding error / wrong length
            raise KeyUnwrapError("Wrapped key could not be unwrapped") from exc

    def public_pem(self) -> bytes:
        return self._public.public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)


def generate_rsa_keypair(passphrase: str, bits: int = 2048) -> tuple[bytes, bytes]:
    """Return (encrypted private PEM, public PEM)."""
    private = rsa.generate_private_key(public_exponent=65537, key_size=bits)
    private_pem = private.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.BestAvailableEncryption(passphrase.encode()),
    )
    public_pem = private.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)
    return private_pem, public_pem


def load_key_wrapper(private_path: Path, passphrase: str, key_id: str, public_path: Path | None = None) -> KeyWrapper:
    if not private_path.is_file():
        raise KeyLoadError(f"RSA private key not found at {private_path}. Run: python -m scripts.generate_rsa_keys")
    try:
        key = serialization.load_pem_private_key(private_path.read_bytes(), password=passphrase.encode() or None)
    except (ValueError, TypeError) as exc:
        raise KeyLoadError("Could not load the RSA private key (wrong RSA_KEY_PASSPHRASE or corrupt file)") from exc
    if not isinstance(key, rsa.RSAPrivateKey):
        raise KeyLoadError("The key file is not an RSA private key")
    wrapper = KeyWrapper(key, key_id)
    # Sanity check: if a public key file is present it must belong to this private key.
    if public_path is not None and public_path.is_file():
        try:
            file_pub = serialization.load_pem_public_key(public_path.read_bytes())
        except ValueError as exc:
            raise KeyLoadError(f"Could not read the RSA public key at {public_path}") from exc
        if file_pub.public_numbers() != key.public_key().public_numbers():  # type: ignore[union-attr]
            raise KeyLoadError("RSA public key file does not match the private key")
    return wrapper
