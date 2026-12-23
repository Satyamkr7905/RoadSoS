"""Alert dispatch endpoints (SMS + WhatsApp)."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, HTTPException

from ..models.schemas import AlertRequest, AlertResult
from ..services.alerts import send_alerts
from ..services.store import store

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


@router.post("/send", response_model=List[AlertResult])
async def send(payload: AlertRequest) -> List[AlertResult]:
    incident = await store.get(payload.incident_id)
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    if not payload.phone_numbers:
        raise HTTPException(status_code=400, detail="phone_numbers required")
    return await send_alerts(incident, payload.phone_numbers, payload.channels)
