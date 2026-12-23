"""Core incident endpoints: report, read, list, stats, and the crew pipeline."""

from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from ..ai.agents import run_emergency_crew
from ..ai import nlp
from ..models.schemas import (
    GeoPoint,
    Incident,
    IncidentCreate,
    IncidentStatus,
    Priority,
    Severity,
)
from ..services.realtime import manager
from ..services.store import new_incident_id, store

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


def _now() -> datetime:
    return datetime.utcnow()


async def _create_incident_record(payload: IncidentCreate) -> Incident:
    incident = Incident(
        id=new_incident_id(),
        description=payload.description,
        location=payload.location,
        location_text=payload.location_text,
        reporter_phone=payload.reporter_phone,
        source=payload.source,
        created_at=_now(),
        updated_at=_now(),
        status=IncidentStatus.REPORTED,
        severity=Severity.MODERATE,
        priority=Priority.MEDIUM,
    )
    await store.create(incident)
    await manager.broadcast("incident.created", incident.model_dump(mode="json"))
    return incident


@router.post("", response_model=Incident, status_code=201)
async def report_incident(payload: IncidentCreate) -> Incident:
    incident = await _create_incident_record(payload)
    # Run the multi-agent pipeline using just the textual description.
    return await run_emergency_crew(incident, raw_text=incident.description)


@router.post("/with-image", response_model=Incident, status_code=201)
async def report_incident_with_image(
    description: str = Form(...),
    lat: Optional[float] = Form(None),
    lng: Optional[float] = Form(None),
    location_text: Optional[str] = Form(None),
    reporter_phone: Optional[str] = Form(None),
    image: UploadFile = File(...),
) -> Incident:
    location = GeoPoint(lat=lat, lng=lng) if lat is not None and lng is not None else None
    payload = IncidentCreate(
        description=description,
        location=location,
        location_text=location_text,
        reporter_phone=reporter_phone,
        source="vision",
    )
    incident = await _create_incident_record(payload)
    image_bytes = await image.read()
    return await run_emergency_crew(incident, raw_text=description, image_bytes=image_bytes)


@router.get("", response_model=List[Incident])
async def list_incidents(limit: int = 100) -> List[Incident]:
    return await store.list(limit=limit)


@router.get("/stats")
async def incident_stats() -> dict:
    return await store.stats()


@router.get("/{incident_id}", response_model=Incident)
async def get_incident(incident_id: str) -> Incident:
    incident = await store.get(incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident


@router.patch("/{incident_id}/status", response_model=Incident)
async def update_status(incident_id: str, status: IncidentStatus) -> Incident:
    updated = await store.update(incident_id, status=status.value)
    if not updated:
        raise HTTPException(status_code=404, detail="Incident not found")
    await manager.broadcast("incident.updated", updated.model_dump(mode="json"))
    return updated


@router.post("/extract", tags=["ai"])
async def extract_only(payload: dict) -> dict:
    """Run only the NLP extraction step (handy for the voice demo)."""
    text = payload.get("text") or ""
    if not text.strip():
        raise HTTPException(status_code=400, detail="text is required")
    extract = await nlp.extract_emergency(text)
    return extract.model_dump(mode="json")
