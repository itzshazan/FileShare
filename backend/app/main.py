"""FastAPI application factory.

Run:  uvicorn app.main:app --reload        (or:  uvicorn app.main:create_app --factory)
"""
from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config import get_settings
from app.core.keys import ensure_dev_keys, get_key_wrapper
from app.crypto.suites import get_suite
from app.database import Base, get_engine, init_engine
from app.routers import api_router

log = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    s = get_settings()
    logging.basicConfig(level=s.log_level.upper(), format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)  # one INFO line per outgoing request is just noise
    s.validate_for_runtime()
    ensure_dev_keys(s)
    wrapper = get_key_wrapper()  # fail fast if the RSA key is missing or the passphrase is wrong
    get_suite(s.cipher_suite)
    engine = init_engine(s.database_url)
    if s.auto_create_tables:
        Base.metadata.create_all(engine)
    if s.is_production and (s.is_sqlite or s.storage_backend == "local"):
        log.warning("Production is using SQLite and/or local-disk storage: data is lost on platforms with ephemeral disks")
    log.info("SecureShare API ready (env=%s, suite=%s, key=%s, storage=%s)", s.environment, s.cipher_suite, wrapper.key_id, s.storage_backend)
    yield
    engine.dispose()


class BodySizeLimitMiddleware:
    """Reject oversized requests by Content-Length before the body is read."""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app, self.max_bytes = app, max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            for name, value in scope["headers"]:
                if name == b"content-length" and value.isdigit() and int(value) > self.max_bytes:
                    response = JSONResponse({"detail": "Request body is too large"}, status_code=413)
                    await response(scope, receive, send)
                    return
        await self.app(scope, receive, send)


def _clean_validation_errors(exc: RequestValidationError) -> list[dict]:
    """FastAPI-style error list with friendlier messages (and nothing the client sent echoed back)."""
    cleaned = []
    for err in exc.errors():
        msg = str(err.get("msg", "Invalid value")).removeprefix("Value error, ")
        cleaned.append({"loc": list(err.get("loc", ())), "msg": msg, "type": err.get("type", "value_error")})
    return cleaned


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(
        title="SecureShare API",
        version="1.0.0",
        description="Secure file sharing: DES-CBC + RSA-2048 + HMAC-SHA-256 + Argon2id.",
        lifespan=lifespan,
        docs_url=None if s.is_production else "/api/docs",
        redoc_url=None,
        openapi_url=None if s.is_production else "/api/openapi.json",
    )

    app.add_middleware(BodySizeLimitMiddleware, max_bytes=(s.max_upload_mb + 1) * 1024 * 1024)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origin_list,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=["Retry-After", "Content-Disposition"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "DENY")
        if request.url.path.startswith("/api"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse({"detail": _clean_validation_errors(exc)}, status_code=422)

    @app.exception_handler(Exception)
    async def unhandled(_request: Request, exc: Exception) -> JSONResponse:
        log.exception("Unhandled error", exc_info=exc)
        return JSONResponse({"detail": "Internal server error"}, status_code=500)

    app.include_router(api_router, prefix="/api")

    def health() -> JSONResponse:
        try:
            with get_engine().connect() as conn:
                conn.execute(text("select 1"))
        except Exception:  # noqa: BLE001
            log.exception("Health check: database unreachable")
            return JSONResponse({"status": "degraded", "database": "unreachable"}, status_code=503)
        return JSONResponse({"status": "ok", "database": "ok"})

    # Render's health check uses /health; /api/health is the same thing through the Vercel rewrite.
    app.add_api_route("/health", health, methods=["GET"], include_in_schema=False)
    app.add_api_route("/api/health", health, methods=["GET"], tags=["health"])
    return app


app = create_app()
