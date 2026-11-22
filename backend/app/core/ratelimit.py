"""Small in-memory sliding-window rate limiter.

State is per process: with several uvicorn workers each one enforces its own window, so the
effective limit is limit x workers. That is fine for brute-force and spam protection on a
single Render instance; use Redis if you ever scale out.
"""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import HTTPException, Request

from app.config import get_settings
from app.core.netinfo import client_ip

_registry: list[RateLimiter] = []


class RateLimiter:
    def __init__(self, name: str, limit: int, window_seconds: int) -> None:
        self.name, self.limit, self.window = name, limit, window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        _registry.append(self)

    def check(self, key: str) -> None:
        if not get_settings().rate_limit_enabled:
            return
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                retry = max(1, int(self.window - (now - hits[0])) + 1)
                raise HTTPException(429, "Too many requests, please try again later.", headers={"Retry-After": str(retry)})
            hits.append(now)
            if len(self._hits) > 10_000:  # drop idle keys so the dict cannot grow without bound
                for k in [k for k, v in self._hits.items() if not v or now - v[-1] >= self.window]:
                    del self._hits[k]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def by_ip(limiter: RateLimiter) -> Callable[[Request], None]:
    """FastAPI dependency factory: limit by client IP."""

    def dependency(request: Request) -> None:
        limiter.check(client_ip(request))

    return dependency


def reset_all() -> None:
    for limiter in _registry:
        limiter.reset()


# ---- limits from the spec (§9.3)
login_limiter = RateLimiter("login", 10, 60)
register_limiter = RateLimiter("register", 5, 60)
forgot_limiter = RateLimiter("forgot-password", 5, 15 * 60)
reset_limiter = RateLimiter("reset-password", 10, 15 * 60)  # guessing reset tokens must stay impractical
oauth_limiter = RateLimiter("oauth", 20, 60)
upload_limiter = RateLimiter("upload", 30, 3600)  # keyed by user id
sensitive_limiter = RateLimiter("sensitive", 10, 60)  # change password / delete account, keyed by user id
