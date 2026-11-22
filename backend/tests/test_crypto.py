"""Cryptography unit tests: DES-CBC, HMAC encrypt-then-MAC, RSA-OAEP key wrapping, the envelope."""
from __future__ import annotations

import os

import pytest

from app.crypto import des_cbc, envelope, suites
from app.crypto.key_wrap import KeyLoadError, KeyUnwrapError, KeyWrapper, generate_rsa_keypair, load_key_wrapper
from app.crypto.suites import Aes256Gcm, DesCbcHmacSha256, IntegrityError

# ----------------------------------------------------------------------------- DES


def _ecb_block(key: bytes, block: bytes) -> bytes:
    """One raw DES block (CBC with a zero IV on a single block == ECB), no padding."""
    enc = des_cbc._cipher(key, bytes(8)).encryptor()
    return enc.update(block) + enc.finalize()


def test_des_known_answer_vectors():
    # Classic textbook example (J. Orlin Grabbe, "The DES Algorithm Illustrated")
    assert _ecb_block(bytes.fromhex("133457799BBCDFF1"), bytes.fromhex("0123456789ABCDEF")).hex() == "85e813540f0ab405"
    # NBS/NIST variable-plaintext style vector
    assert _ecb_block(bytes.fromhex("0E329232EA6D0D73"), bytes.fromhex("8787878787878787")).hex() == "0000000000000000"
    # key = all-ones-parity zero key, zero plaintext
    assert _ecb_block(bytes.fromhex("0101010101010101"), bytes(8)).hex() == "8ca64de9c1b123a7"


def test_cbc_chaining_matches_manual_construction():
    key, iv = bytes.fromhex("133457799BBCDFF1"), bytes.fromhex("0102030405060708")
    p1, p2 = b"ABCDEFGH", b"IJKLMNOP"
    c1 = _ecb_block(key, bytes(a ^ b for a, b in zip(p1, iv)))
    c2 = _ecb_block(key, bytes(a ^ b for a, b in zip(p2, c1)))
    c_pad = _ecb_block(key, bytes(a ^ b for a, b in zip(bytes([8]) * 8, c2)))  # full PKCS#7 padding block
    assert des_cbc.encrypt(key, iv, p1 + p2) == c1 + c2 + c_pad


@pytest.mark.parametrize("size", [0, 1, 7, 8, 9, 15, 16, 1000, 65537])
def test_des_roundtrip_and_ciphertext_length(size):
    key, iv, data = des_cbc.generate_key(), des_cbc.generate_iv(), os.urandom(size)
    ct = des_cbc.encrypt(key, iv, data)
    assert len(ct) == des_cbc.ciphertext_length(size) and len(ct) % 8 == 0
    assert des_cbc.decrypt(key, iv, ct) == data


def test_des_wrong_key_or_iv_does_not_recover_plaintext():
    key, iv = des_cbc.generate_key(), des_cbc.generate_iv()
    data = b"top secret " * 10
    ct = des_cbc.encrypt(key, iv, data)
    other = des_cbc.generate_key()
    try:
        assert des_cbc.decrypt(other, iv, ct) != data
    except ValueError:
        pass  # almost always: the padding does not validate


def test_pkcs7_padding_rules():
    assert des_cbc.pkcs7_pad(b"") == bytes([8]) * 8
    assert des_cbc.pkcs7_pad(b"1234567") == b"1234567\x01"
    assert des_cbc.pkcs7_pad(b"12345678") == b"12345678" + bytes([8]) * 8
    assert des_cbc.pkcs7_unpad(des_cbc.pkcs7_pad(b"hello")) == b"hello"
    for bad in (b"", b"1234567", b"1234567\x00", b"123456\x03\x03", b"1234567\x09", b"12345\x01\x02\x03"):
        with pytest.raises(des_cbc.PaddingError):
            des_cbc.pkcs7_unpad(bad if len(bad) % 8 == 0 else bad.ljust(8, b"x"))


def test_des_rejects_bad_sizes():
    with pytest.raises(ValueError):
        des_cbc.encrypt(b"short", bytes(8), b"x")
    with pytest.raises(ValueError):
        des_cbc.encrypt(bytes(8), b"short", b"x")
    with pytest.raises(des_cbc.PaddingError):
        des_cbc.decrypt(bytes(8), bytes(8), b"123")


def test_weak_keys_are_detected_ignoring_parity_bits():
    assert des_cbc.is_weak_key(bytes.fromhex("0101010101010101"))
    assert des_cbc.is_weak_key(bytes.fromhex("0000000000000000"))  # same key once parity bits are ignored
    assert des_cbc.is_weak_key(bytes.fromhex("FEE0FEE0FEF1FEF1"))
    assert not des_cbc.is_weak_key(bytes.fromhex("133457799BBCDFF1"))
    assert not any(des_cbc.is_weak_key(des_cbc.generate_key()) for _ in range(200))


# ----------------------------------------------------------------------------- suites

SUITE_CLASSES = [DesCbcHmacSha256, Aes256Gcm]


@pytest.mark.parametrize("cls", SUITE_CLASSES)
@pytest.mark.parametrize("size", [1, 8, 1000, 100_000])
def test_suite_roundtrip(cls, size):
    suite, data = cls(), os.urandom(size)
    s = suite.seal(data)
    assert len(s.ciphertext) == suite.ciphertext_length(size)
    assert suite.open(ciphertext=s.ciphertext, iv=s.iv, tag=s.tag, key_material=s.key_material) == data


@pytest.mark.parametrize("cls", SUITE_CLASSES)
def test_every_seal_uses_fresh_keys_and_iv(cls):
    suite, data = cls(), b"same plaintext every time"
    a, b = suite.seal(data), suite.seal(data)
    assert a.key_material != b.key_material and a.iv != b.iv and a.ciphertext != b.ciphertext


@pytest.mark.parametrize("cls", SUITE_CLASSES)
def test_any_flipped_bit_in_ciphertext_iv_or_tag_is_rejected(cls):
    suite = cls()
    s = suite.seal(os.urandom(300))

    def flip(buf: bytes, i: int) -> bytes:
        b = bytearray(buf)
        b[i] ^= 0x01
        return bytes(b)

    for i in range(0, len(s.ciphertext), 7):
        with pytest.raises(IntegrityError):
            suite.open(ciphertext=flip(s.ciphertext, i), iv=s.iv, tag=s.tag, key_material=s.key_material)
    for i in range(len(s.iv)):
        with pytest.raises(IntegrityError):
            suite.open(ciphertext=s.ciphertext, iv=flip(s.iv, i), tag=s.tag, key_material=s.key_material)
    for i in range(len(s.tag)):
        with pytest.raises(IntegrityError):
            suite.open(ciphertext=s.ciphertext, iv=s.iv, tag=flip(s.tag, i), key_material=s.key_material)
    with pytest.raises(IntegrityError):
        suite.open(ciphertext=s.ciphertext[:-8], iv=s.iv, tag=s.tag, key_material=s.key_material)  # truncated
    with pytest.raises(IntegrityError):
        suite.open(ciphertext=s.ciphertext, iv=s.iv, tag=s.tag, key_material=s.key_material[:-1])


def test_hmac_is_verified_before_any_decryption(monkeypatch):
    suite = DesCbcHmacSha256()
    s = suite.seal(b"payload")

    def boom(*_a, **_k):
        raise AssertionError("decrypt() ran although the MAC was invalid")

    monkeypatch.setattr(des_cbc, "decrypt", boom)
    tampered = bytearray(s.ciphertext)
    tampered[0] ^= 1
    with pytest.raises(IntegrityError, match="HMAC"):
        suite.open(ciphertext=bytes(tampered), iv=s.iv, tag=s.tag, key_material=s.key_material)


def test_tag_binds_the_iv_not_just_the_ciphertext():
    suite = DesCbcHmacSha256()
    s = suite.seal(b"x" * 64)
    with pytest.raises(IntegrityError):
        suite.open(ciphertext=s.ciphertext, iv=des_cbc.generate_iv(), tag=s.tag, key_material=s.key_material)


def test_suite_registry():
    assert suites.get_suite("DES-CBC-HMAC-SHA256").name == "DES-CBC-HMAC-SHA256"
    assert suites.get_suite("AES-256-GCM").name == "AES-256-GCM"
    with pytest.raises(suites.UnknownSuiteError):
        suites.get_suite("ROT13")


# ----------------------------------------------------------------------------- RSA key wrapping


def test_wrap_unwrap_roundtrip_and_size(wrapper):
    material = os.urandom(40)
    wrapped = wrapper.wrap(material)
    assert len(wrapped) == 256 == wrapper.wrapped_size
    assert wrapper.unwrap(wrapped) == material
    assert wrapper.wrap(material) != wrapped  # OAEP is randomised


def test_unwrap_rejects_tampered_and_foreign_wrapped_keys(wrapper):
    wrapped = bytearray(wrapper.wrap(os.urandom(40)))
    wrapped[10] ^= 1
    with pytest.raises(KeyUnwrapError):
        wrapper.unwrap(bytes(wrapped))
    with pytest.raises(KeyUnwrapError):
        wrapper.unwrap(b"short")
    other_private, _ = generate_rsa_keypair("another-passphrase")
    from cryptography.hazmat.primitives import serialization

    other = KeyWrapper(serialization.load_pem_private_key(other_private, b"another-passphrase"), "other")  # type: ignore[arg-type]
    with pytest.raises(KeyUnwrapError):
        wrapper.unwrap(other.wrap(os.urandom(40)))


def test_key_files_load_and_are_validated(rsa_key_files):
    private, public, passphrase = rsa_key_files
    w = load_key_wrapper(private, passphrase, "kek-test", public)
    assert w.key_id == "kek-test"
    assert private.read_bytes().startswith(b"-----BEGIN ENCRYPTED PRIVATE KEY-----")  # passphrase protected
    with pytest.raises(KeyLoadError, match="(?i)passphrase"):
        load_key_wrapper(private, "wrong", "kek-test")
    with pytest.raises(KeyLoadError, match="not found"):
        load_key_wrapper(private.with_name("missing.pem"), passphrase, "kek-test")


def test_mismatched_public_key_file_is_detected(tmp_path, rsa_key_files):
    private, _public, passphrase = rsa_key_files
    _p, other_public = generate_rsa_keypair("x")
    bad = tmp_path / "other_public.pem"
    bad.write_bytes(other_public)
    with pytest.raises(KeyLoadError, match="does not match"):
        load_key_wrapper(private, passphrase, "kek-test", bad)


# ----------------------------------------------------------------------------- envelope


@pytest.mark.parametrize("suite_cls", SUITE_CLASSES)
def test_envelope_roundtrip(wrapper, suite_cls):
    data = os.urandom(5000)
    e = envelope.encrypt_file(data, suite=suite_cls(), wrapper=wrapper)
    assert e.suite == suite_cls.name and e.kek_id == wrapper.key_id
    assert e.sha256_hex == envelope.fingerprint(data)
    assert data not in e.ciphertext
    out = envelope.decrypt_file(
        ciphertext=e.ciphertext, iv=e.iv, tag=e.tag, wrapped_key=e.wrapped_key, suite_name=e.suite,
        kek_id=e.kek_id, sha256_hex=e.sha256_hex, wrapper=wrapper,
    )
    assert out == data


def _decrypt(e, wrapper, **override):
    args = dict(
        ciphertext=e.ciphertext, iv=e.iv, tag=e.tag, wrapped_key=e.wrapped_key, suite_name=e.suite,
        kek_id=e.kek_id, sha256_hex=e.sha256_hex, wrapper=wrapper,
    )
    args.update(override)
    return envelope.decrypt_file(**args)


def test_envelope_detects_every_kind_of_tampering(wrapper):
    e = envelope.encrypt_file(os.urandom(2000), suite=DesCbcHmacSha256(), wrapper=wrapper)
    flipped = bytearray(e.ciphertext)
    flipped[len(flipped) // 2] ^= 1
    with pytest.raises(IntegrityError):
        _decrypt(e, wrapper, ciphertext=bytes(flipped))
    with pytest.raises(IntegrityError, match="[Ww]rapped"):
        _decrypt(e, wrapper, wrapped_key=bytes(256))
    with pytest.raises(IntegrityError, match="fingerprint"):
        _decrypt(e, wrapper, sha256_hex="0" * 64)


def test_envelope_refuses_a_file_wrapped_with_a_different_kek_id(wrapper):
    e = envelope.encrypt_file(b"data", suite=DesCbcHmacSha256(), wrapper=wrapper)
    with pytest.raises(envelope.KeyMismatchError):
        _decrypt(e, wrapper, kek_id="kek-older")
