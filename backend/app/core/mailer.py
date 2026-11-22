"""Outgoing e-mail for password-reset links.

``EMAIL_BACKEND=console`` prints the message (development only); ``resend`` sends it through the Resend API.
"""
from __future__ import annotations

import logging

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)


def send_email(to: str, subject: str, text: str) -> None:
    """Best effort: failures are logged, never raised (the caller must not reveal whether an account exists)."""
    s = get_settings()
    if s.email_backend == "resend":
        try:
            r = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {s.resend_api_key}"},
                json={"from": s.email_from, "to": [to], "subject": subject, "text": text},
                timeout=10,
            )
            if r.status_code >= 300:
                log.error("Resend rejected the e-mail (HTTP %s): %s", r.status_code, r.text[:200])
        except httpx.HTTPError:
            log.exception("Could not reach Resend")
        return
    if s.is_production:
        log.warning("EMAIL_BACKEND=console in production: not printing the message to the logs")
        return
    log.info("E-mail (console backend)\n  To: %s\n  Subject: %s\n\n%s", to, subject, text)
