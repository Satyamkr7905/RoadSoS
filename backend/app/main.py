"""RoadSoS — AI-powered emergency response platform.

Run with::

    uvicorn app.main:app --reload --port 8000

The frontend lives in ``../frontend`` and talks to this API.
"""

from __future__ import annotations

import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from .config import get_settings
from .routers import alerts, hotspots, incidents, maps, realtime, vision, voice

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("roadsos")

settings = get_settings()

app = FastAPI(
    title=f"{settings.app_name} API",
    version=settings.app_version,
    description=(
        "Software-only AI platform for road emergency response. "
        "Voice SOS, computer-vision crash detection, multi-agent dispatch, "
        "hotspot prediction, hospital routing, and SMS/WhatsApp alerts."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["meta"])
async def health() -> dict:
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "ai": {
            "gemini": settings.gemini_enabled,
            "openrouteservice": settings.ors_enabled,
            "twilio": settings.twilio_enabled,
            "whatsapp": settings.whatsapp_enabled,
            "firebase": settings.firebase_enabled,
            "cnn": _cnn_available(),
            "crewai": settings.use_crewai,
            "live_tracking": True,
        },
    }


def _cnn_available() -> bool:
    try:
        from .ai.cnn import is_available

        return is_available()
    except Exception:
        return False


FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
_SPA_BLOCKLIST = {"docs", "redoc", "openapi.json", "health", "ws"}


def _frontend_ready() -> bool:
    return (FRONTEND_DIST / "index.html").is_file()


@app.get("/", tags=["meta"])
async def root():
    if _frontend_ready():
        return FileResponse(FRONTEND_DIST / "index.html")
    return JSONResponse(
        {
            "name": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "health": "/health",
            "websocket": "/ws",
        }
    )


app.include_router(incidents.router)
app.include_router(voice.router)
app.include_router(vision.router)
app.include_router(maps.router)
app.include_router(hotspots.router)
app.include_router(alerts.router)
app.include_router(realtime.router)


@app.get("/{full_path:path}", include_in_schema=False)
async def spa(full_path: str):
    """Serve the built React app, including client-side routes."""
    if not _frontend_ready():
        raise HTTPException(status_code=404, detail="Frontend build not found")
    if full_path in _SPA_BLOCKLIST or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not found")

    candidate = (FRONTEND_DIST / full_path).resolve()
    try:
        candidate.relative_to(FRONTEND_DIST.resolve())
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Not found") from exc

    if candidate.is_file():
        return FileResponse(candidate)
    return FileResponse(FRONTEND_DIST / "index.html")


@app.on_event("startup")
async def _startup() -> None:
    log.info("RoadSoS API starting — gemini=%s, ors=%s, twilio=%s, whatsapp=%s",
             settings.gemini_enabled, settings.ors_enabled,
             settings.twilio_enabled, settings.whatsapp_enabled)
