"""Create the RSA-2048 key-encryption key pair.

    python -m scripts.generate_rsa_keys                # uses RSA_KEY_PASSPHRASE from .env, writes to keys/
    python -m scripts.generate_rsa_keys --out /etc/secrets --passphrase "..."

The private key is written passphrase-encrypted (PKCS#8). It is NEVER stored in the database: keep it
out of git (keys/ is ignored) and, in production, mount it as a secret file (Render: /etc/secrets/).
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
from pathlib import Path

from app.config import BACKEND_DIR, get_settings
from app.crypto.key_wrap import generate_rsa_keypair


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", type=Path, default=BACKEND_DIR / "keys", help="output directory (default: backend/keys)")
    p.add_argument("--passphrase", help="passphrase for the private key (default: RSA_KEY_PASSPHRASE, else prompt)")
    p.add_argument("--bits", type=int, default=2048, choices=(2048, 3072, 4096))
    p.add_argument("--force", action="store_true", help="overwrite existing keys (files encrypted with the old key become UNREADABLE)")
    args = p.parse_args(argv)

    private_path, public_path = args.out / "server_private.pem", args.out / "server_public.pem"
    if (private_path.exists() or public_path.exists()) and not args.force:
        print(f"Refusing to overwrite {private_path}.\nEvery stored file key is wrapped with it; replacing it makes existing files undecryptable.\nPass --force only if you really mean it.", file=sys.stderr)
        return 1

    passphrase = args.passphrase or get_settings().rsa_key_passphrase or os.environ.get("RSA_KEY_PASSPHRASE") or getpass.getpass("Passphrase for the new private key: ")
    if not passphrase:
        print("A passphrase is required.", file=sys.stderr)
        return 1

    private_pem, public_pem = generate_rsa_keypair(passphrase, args.bits)
    args.out.mkdir(parents=True, exist_ok=True)
    private_path.write_bytes(private_pem)
    public_path.write_bytes(public_pem)
    try:
        private_path.chmod(0o600)
    except OSError:  # Windows: permissions are managed by ACLs
        pass
    print(f"Wrote {private_path} (encrypted) and {public_path}.\nSet RSA_KEY_PASSPHRASE to the passphrase you used and keep it somewhere safe: without it the key is useless.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
