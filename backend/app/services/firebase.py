"""Optional Firebase integration (Firestore + Realtime DB).

Activates only when ``FIREBASE_CREDENTIALS`` points to a service-account JSON
and the ``firebase-admin`` package is installed. Otherwise every function is a
no-op and the app keeps using the local JSON store — preserving the existing
zero-setup behaviour.

Usage:
- ``mirror_incident(incident)``  → upsert into Firestore ``incidents`` collection
- ``push_ambulance(id, data)``   → write live position to Realtime DB
"""

from __future__ import annotations

import logging
from typing import Optional

from ..config import get_settings

log = logging.getLogger("roadsos.firebase")

_app = None
_db = None
_initialized = False
_enabled = False


def _init() -> bool:
    global _app, _db, _initialized, _enabled
    if _initialized:
        return _enabled
    _initialized = True

    settings = get_settings()
    if not settings.firebase_enabled:
        _enabled = False
        return False
    try:
        import firebase_admin  # type: ignore
        from firebase_admin import credentials, firestore  # type: ignore

        cred = credentials.Certificate(settings.firebase_credentials)
        options = {}
        if settings.firebase_db_url:
            options["databaseURL"] = settings.firebase_db_url
        _app = firebase_admin.initialize_app(cred, options or None)
        _db = firestore.client()
        _enabled = True
        log.info("Firebase initialized (Firestore active).")
    except Exception as exc:  # noqa: BLE001
        log.warning("Firebase init failed (%s); using local store.", exc)
        _enabled = False
    return _enabled


def is_enabled() -> bool:
    return _init()


def mirror_incident(incident) -> None:
    """Upsert an incident document into Firestore (best-effort)."""
    if not _init() or _db is None:
        return
    try:
        data = incident.model_dump(mode="json")
        _db.collection("incidents").document(incident.id).set(data, merge=True)
    except Exception as exc:  # noqa: BLE001
        log.debug("Firestore mirror failed: %s", exc)


def push_ambulance(incident_id: str, ambulance: dict) -> None:
    """Write a live ambulance position to Realtime DB (best-effort)."""
    if not _init():
        return
    try:
        from firebase_admin import db  # type: ignore

        settings = get_settings()
        if not settings.firebase_db_url:
            return
        db.reference(f"ambulances/{incident_id}").set(ambulance)
    except Exception as exc:  # noqa: BLE001
        log.debug("Realtime DB push failed: %s", exc)
