"""Small helpers shared by the API tests."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient


def upload(client: TestClient, acct, name: str = "note.txt", data: bytes = b"hello secure world", expect: int | None = 201):
    r = client.post("/api/files", headers=acct.h, files={"file": (name, data, "application/octet-stream")})
    if expect is not None:
        assert r.status_code == expect, r.text
    return r


def share(client: TestClient, owner, file_id: str, recipient_email: str, permission: str = "download", expires_at: datetime | None = None, expect: int | None = 201):
    body = {"recipient_email": recipient_email, "permission": permission, "expires_at": expires_at.isoformat() if expires_at else None}
    r = client.post(f"/api/files/{file_id}/shares", headers=owner.h, json=body)
    if expect is not None:
        assert r.status_code == expect, r.text
    return r


def future(**kw) -> datetime:
    return datetime.now(timezone.utc) + timedelta(**kw)


def audit(client: TestClient, acct, **params) -> list[dict]:
    r = client.get("/api/audit", headers=acct.h, params={"range": "all", **params})
    assert r.status_code == 200, r.text
    return r.json()["items"]


def actions(client: TestClient, acct, **params) -> list[str]:
    return [e["action"] for e in audit(client, acct, **params)]


def notifications(client: TestClient, acct, **params) -> list[dict]:
    r = client.get("/api/notifications", headers=acct.h, params=params)
    assert r.status_code == 200, r.text
    return r.json()["items"]
