"""Fill a DEVELOPMENT database with demo users, encrypted files, shares and activity.

    python -m scripts.seed_demo            # create the demo data (skips if the demo user already exists)
    python -m scripts.seed_demo --reset    # delete the three demo accounts first, then recreate them

It drives the real API in-process (register, login, upload, share, download, ...), so the audit trail,
notifications and encryption are all genuine. Everything is created through the same code paths as the website.
Demo login: demo@secureshare.dev / SecureShare2026  (the same account the frontend's mock mode uses).
"""
from __future__ import annotations

import argparse
import io
import os
import struct
import sys
import uuid
import zipfile
import zlib
from datetime import datetime, timedelta, timezone

PASSWORD = "SecureShare2026"
DEMO = ("demo@secureshare.dev", "Shazan Khan")
OJHA = ("shivam.ojha@secureshare.dev", "Shivam Ojha")
SHIVAM = ("shivam@secureshare.dev", "Shivam")


# ----------------------------------------------------------------------------- tiny valid sample files


def make_pdf(title: str, body: str) -> bytes:
    text = f"BT /F1 22 Tf 72 740 Td ({title}) Tj /F1 12 Tf 0 -34 Td ({body}) Tj ET"
    objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(text)} >>\nstream\n{text}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode()
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets)
    return out + f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()


def make_png(width: int = 160, height: int = 96) -> bytes:
    rows = b"".join(b"\x00" + bytes(v for x in range(width) for v in (x * 255 // width, y * 255 // height, 160)) for y in range(height))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


def make_zip(files: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, text in files.items():
            z.writestr(name, text)
    return buf.getvalue()


def csv_text(header: str, rows: int) -> bytes:
    return (header + "\n" + "\n".join(",".join(str((r * 7 + c * 13) % 97) for c in range(len(header.split(",")))) for r in range(rows))).encode()


# ----------------------------------------------------------------------------- seeding


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--reset", action="store_true", help="delete the demo accounts (and their files) first")
    args = p.parse_args(argv)

    os.environ.setdefault("RATE_LIMIT_ENABLED", "false")  # the seeder makes many requests from one address
    from app.config import get_settings

    get_settings.cache_clear()
    if get_settings().is_production:
        print("Refusing to seed a production environment.", file=sys.stderr)
        return 1

    from fastapi.testclient import TestClient

    from app.main import create_app
    from scripts.tamper_demo import tamper_file

    # Pretend to be a browser on a documentation-range IP, so the seeded audit rows look like real sign-ins.
    browser = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"}
    with TestClient(create_app(), client=("203.0.113.9", 50123), headers=browser) as c:

        def login(email: str, password: str = PASSWORD):
            r = c.post("/api/auth/login", json={"email": email, "password": password})
            return {"Authorization": f"Bearer {r.json()['access_token']}"} if r.status_code == 200 else None

        if args.reset:
            for email, _ in (DEMO, OJHA, SHIVAM):
                h = login(email)
                if h:
                    c.request("DELETE", "/api/auth/me", headers=h, json={"password": PASSWORD, "confirm": "DELETE"})
                    print(f"deleted {email}")
        elif login(DEMO[0]):
            print("Demo data already exists (use --reset to rebuild it). Login: demo@secureshare.dev / " + PASSWORD)
            return 0

        for email, name in (DEMO, OJHA, SHIVAM):
            r = c.post("/api/auth/register", json={"email": email, "full_name": name, "password": PASSWORD})
            if r.status_code != 201:
                print(f"Could not create {email}: {r.status_code} {r.text}", file=sys.stderr)
                return 1
        demo, ojha, shivam = login(DEMO[0]), login(OJHA[0]), login(SHIVAM[0])

        def upload(h, name: str, data: bytes) -> str:
            r = c.post("/api/files", headers=h, files={"file": (name, data, "application/octet-stream")})
            assert r.status_code == 201, r.text
            return r.json()["id"]

        def share(h, file_id: str, email: str, permission: str, expires: timedelta | None = None) -> int:
            body = {"recipient_email": email, "permission": permission, "expires_at": (datetime.now(timezone.utc) + expires).isoformat() if expires else None}
            r = c.post(f"/api/files/{file_id}/shares", headers=h, json=body)
            assert r.status_code == 201, r.text
            return r.json()["id"]

        # Shazan's own files
        report = upload(demo, "project-report.pdf", make_pdf("SecureShare project report", "Hybrid encryption: DES-CBC + RSA-2048 + HMAC-SHA-256."))
        upload(demo, "meeting-notes.txt", b"Meeting notes\n- agree API contract\n- review the threat model\n- demo on Friday\n")
        budget = upload(demo, "budget-2026.csv", csv_text("item,q1,q2,q3,q4", 40))
        diagram = upload(demo, "architecture-diagram.png", make_png())
        upload(demo, "survey-results.csv", csv_text("respondent,score,time", 120))
        source = upload(demo, "source-code.zip", make_zip({"README.txt": "SecureShare source snapshot\n", "app/main.py": "print('hello')\n"}))
        tamper = upload(demo, "tamper-demo.zip", make_zip({"note.txt": "This file's stored ciphertext gets one bit flipped.\n"}))
        # the other two team members' files
        threat = upload(ojha, "threat-model.pdf", make_pdf("Threat model", "Stolen DB, stolen storage, sniffing, tampering, brute force."))
        notes = upload(ojha, "lab-notes.txt", b"DES lab notes: 16 Feistel rounds, 64-bit blocks, 56-bit key.\n")
        bench = upload(shivam, "des-benchmarks.csv", csv_text("size_kb,des_ms,aes_ms", 25))

        # sharing
        share(demo, report, OJHA[0], "download", timedelta(days=7))
        share(demo, report, SHIVAM[0], "view")
        share(demo, budget, OJHA[0], "download", timedelta(days=1))
        revoked = share(demo, diagram, SHIVAM[0], "download")
        share(demo, source, SHIVAM[0], "download", timedelta(days=30))
        share(ojha, threat, DEMO[0], "download", timedelta(days=2))
        share(ojha, notes, DEMO[0], "view")
        share(shivam, bench, DEMO[0], "download", timedelta(hours=10))
        c.delete(f"/api/shares/{revoked}", headers=demo)  # revoked, then Shivam tries anyway -> an ACCESS_DENIED alert
        c.get(f"/api/files/{diagram}", headers=shivam)

        # activity: a download by a recipient, two wrong passwords, an integrity failure
        c.get(f"/api/files/{report}/download", headers=ojha)
        for _ in range(2):
            c.post("/api/auth/login", json={"email": DEMO[0], "password": "not-the-password-1"})
        demo = login(DEMO[0])

        tamper_file(uuid.UUID(tamper))
        c.get(f"/api/files/{tamper}/download", headers=demo)  # 422 + INTEGRITY_FAILURE + notification

    print("Seeded. Login: demo@secureshare.dev / " + PASSWORD)
    print("  also: shivam.ojha@secureshare.dev and shivam@secureshare.dev (same password)")
    print("  tamper-demo.zip has been tampered with on purpose: downloading it shows the integrity check failing.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
