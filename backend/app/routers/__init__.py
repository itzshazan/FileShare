from fastapi import APIRouter

from app.routers import audit, auth, contact, dashboard, files, notifications, oauth, shares

api_router = APIRouter()
for module in (auth, oauth, dashboard, files, shares, audit, notifications, contact):
    api_router.include_router(module.router)
