"""Time encryption + decryption for each cipher suite (numbers for the project report).

    python -m scripts.benchmark [--sizes 1,100,1024,10240] [--repeat 3]      # sizes in KB

DES here is single DES computed as EDE3 with three identical keys, so it costs about 3x a native DES.
"""
from __future__ import annotations

import argparse
import os
import time

from app.crypto import envelope
from app.crypto.key_wrap import generate_rsa_keypair
from app.crypto.suites import SUITES


def best_of(n: int, fn) -> float:
    times = []
    for _ in range(n):
        t = time.perf_counter()
        fn()
        times.append(time.perf_counter() - t)
    return min(times)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--sizes", default="1,100,1024,10240,25600", help="comma-separated sizes in KB")
    p.add_argument("--repeat", type=int, default=3)
    args = p.parse_args(argv)

    from cryptography.hazmat.primitives import serialization

    from app.crypto.key_wrap import KeyWrapper

    private_pem, _ = generate_rsa_keypair("bench")
    wrapper = KeyWrapper(serialization.load_pem_private_key(private_pem, b"bench"), "bench")  # type: ignore[arg-type]

    print(f"{'suite':<22}{'size':>9}{'encrypt ms':>13}{'decrypt ms':>13}{'MB/s (enc)':>12}")
    for kb in (int(s) for s in args.sizes.split(",")):
        data = os.urandom(kb * 1024)
        for name, suite in SUITES.items():
            enc = envelope.encrypt_file(data, suite=suite, wrapper=wrapper)
            t_enc = best_of(args.repeat, lambda: envelope.encrypt_file(data, suite=suite, wrapper=wrapper))
            t_dec = best_of(
                args.repeat,
                lambda: envelope.decrypt_file(
                    ciphertext=enc.ciphertext, iv=enc.iv, tag=enc.tag, wrapped_key=enc.wrapped_key, suite_name=enc.suite,
                    kek_id=enc.kek_id, sha256_hex=enc.sha256_hex, wrapper=wrapper,
                ),
            )
            print(f"{name:<22}{kb:>7} KB{t_enc * 1000:>13.2f}{t_dec * 1000:>13.2f}{kb / 1024 / t_enc:>12.1f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
