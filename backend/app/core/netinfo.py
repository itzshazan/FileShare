"""Client IP and user-agent helpers."""
from __future__ import annotations

import re

from fastapi import Request

from app.config import get_settings


def client_ip(request: Request | None) -> str:
    if request is None:
        return "-"
    if get_settings().trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()[:45] or "-"
    return (request.client.host if request.client else "-")[:45]


def user_agent(request: Request | None) -> str:
    if request is None:
        return ""
    return request.headers.get("user-agent", "")[:255]


def parse_device(ua: str | None) -> str:
    """'Chrome on Windows' style summary of a user-agent string."""
    if not ua:
        return "Unknown"
    if re.search(r"Edg/", ua):
        browser = "Edge"
    elif re.search(r"Firefox/", ua):
        browser = "Firefox"
    elif re.search(r"Chrome/", ua):
        browser = "Chrome"
    elif re.search(r"Safari/", ua):
        browser = "Safari"
    elif re.search(r"python-httpx|python-requests|curl/", ua, re.I):
        browser = "API client"
    else:
        browser = "Browser"
    if re.search(r"Windows", ua):
        os_name = "Windows"
    elif re.search(r"Android", ua):
        os_name = "Android"
    elif re.search(r"iPhone|iPad", ua):
        os_name = "iOS"
    elif re.search(r"Mac OS", ua):
        os_name = "macOS"
    elif re.search(r"Linux", ua):
        os_name = "Linux"
    else:
        os_name = "Unknown OS"
    return f"{browser} on {os_name}"
