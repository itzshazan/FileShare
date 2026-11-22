from fastapi.testclient import TestClient

from app.main import create_app


def test_app_boots_and_health_reports_ok(settings_env):
    with TestClient(create_app()) as client:
        for path in ("/health", "/api/health"):
            r = client.get(path)
            assert r.status_code == 200, r.text
            assert r.json() == {"status": "ok", "database": "ok"}
        assert client.get("/api/auth/me").status_code == 401
