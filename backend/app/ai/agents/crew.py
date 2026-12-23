"""Hand-rolled multi-agent pipeline.

We keep the public shape of CrewAI (agents with role + goal + backstory)
but execute them inline with our own async tasks so the demo runs in a
single Python process without extra cloud calls. Swap to ``crewai`` later
if you want full LLM-driven orchestration.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime
from typing import Awaitable, Callable, Dict, List, Optional

from ...models.schemas import (
    AgentStep,
    EmergencyExtract,
    GeoPoint,
    Hospital,
    Incident,
    IncidentStatus,
    Priority,
    Route,
    Severity,
    VisionAnalysis,
)
from ...services.realtime import manager
from .. import nlp
from .. import vision as vision_ai
from ...services.maps import find_nearest_hospital
from ...services.routing import build_route


@dataclass
class Agent:
    name: str
    role: str
    goal: str

    async def act(self, action: str, payload: Dict) -> Dict:  # overridden
        raise NotImplementedError


_SEVERITY_TO_PRIORITY = {
    Severity.MINOR: Priority.LOW,
    Severity.MODERATE: Priority.MEDIUM,
    Severity.SEVERE: Priority.HIGH,
    Severity.CRITICAL: Priority.CRITICAL,
}


async def _run_step(
    incident: Incident,
    agent_name: str,
    role: str,
    action: str,
    func: Callable[[], Awaitable[Dict]],
) -> AgentStep:
    started = datetime.utcnow()
    await manager.broadcast(
        "agent.start",
        {
            "incident_id": incident.id,
            "agent": agent_name,
            "role": role,
            "action": action,
            "ts": started.isoformat() + "Z",
        },
    )
    output = await func()
    finished = datetime.utcnow()
    step = AgentStep(
        agent=agent_name,
        role=role,
        action=action,
        output=output,
        started_at=started,
        finished_at=finished,
        duration_ms=int((finished - started).total_seconds() * 1000),
    )
    await manager.broadcast(
        "agent.finish",
        {
            "incident_id": incident.id,
            "agent": agent_name,
            "role": role,
            "action": action,
            "output": output,
            "duration_ms": step.duration_ms,
        },
    )
    return step


async def run_emergency_crew(
    incident: Incident,
    raw_text: str,
    image_bytes: Optional[bytes] = None,
) -> Incident:
    """Run the full emergency response pipeline through 5 cooperating agents."""

    from ...services.store import store  # local import avoids cycle

    log: List[AgentStep] = list(incident.agent_log)

    # ── 1. Triage Agent (NLP) ──────────────────────────────────────────────
    async def _triage() -> Dict:
        # Prefer real CrewAI orchestration when enabled; else Gemini/heuristic.
        try:
            from .crewai_runner import try_extract

            crew_data = try_extract(raw_text)
        except Exception:
            crew_data = None
        if crew_data:
            sev = str(crew_data.get("severity", "moderate")).lower()
            if sev not in Severity._value2member_map_:
                sev = "moderate"
            return EmergencyExtract(
                emergency_type=str(crew_data.get("emergency_type") or "road accident"),
                location=crew_data.get("location"),
                severity=Severity(sev),
                vehicle_type=crew_data.get("vehicle_type"),
                victim_state=crew_data.get("victim_state"),
                confidence=float(crew_data.get("confidence") or 0.85),
                reasoning=crew_data.get("reasoning"),
            ).model_dump()
        extract: EmergencyExtract = await nlp.extract_emergency(raw_text)
        return extract.model_dump()

    triage_step = await _run_step(
        incident, "Triage", "Emergency NLP Specialist", "extract_structured_emergency", _triage,
    )
    log.append(triage_step)
    extract_data = triage_step.output

    severity = Severity(extract_data.get("severity", "moderate"))

    # ── 2. Vision Agent (if image provided) ────────────────────────────────
    vision_summary: Dict = {"objects": [], "severity": severity.value}
    if image_bytes:
        async def _vision() -> Dict:
            v: VisionAnalysis = await vision_ai.analyze_image(image_bytes)
            return v.model_dump()

        vision_step = await _run_step(
            incident, "Vision", "Crash Image Analyst", "yolo_detect + cnn_severity", _vision,
        )
        log.append(vision_step)
        vision_summary = vision_step.output
        # Upgrade severity if vision says worse
        v_sev = Severity(vision_summary.get("severity", severity.value))
        if list(Severity).index(v_sev) > list(Severity).index(severity):
            severity = v_sev

    # ── 3. Severity / Dispatch Reasoning Agent (Gemini-style) ──────────────
    async def _reason() -> Dict:
        return await nlp.reason_dispatch(vision_summary, severity)

    reason_step = await _run_step(
        incident, "Dispatch", "Senior Dispatch Officer", "reason_priority_and_resources", _reason,
    )
    log.append(reason_step)

    # ── 4. Hospital Agent ──────────────────────────────────────────────────
    location: Optional[GeoPoint] = incident.location
    hospital: Optional[Hospital] = None

    if location is not None:
        async def _hospital() -> Dict:
            h = await find_nearest_hospital(
                location.lat, location.lng, trauma_preferred=severity in (Severity.SEVERE, Severity.CRITICAL)
            )
            return h.model_dump() if h else {}

        hosp_step = await _run_step(
            incident, "Hospital", "Hospital Coordinator", "find_nearest_trauma_or_general", _hospital,
        )
        log.append(hosp_step)
        if hosp_step.output:
            hospital = Hospital.model_validate(hosp_step.output)

    # ── 5. Route Agent ─────────────────────────────────────────────────────
    route: Optional[Route] = None
    if location is not None and hospital is not None:
        async def _route() -> Dict:
            r = await build_route(location, hospital.location)
            return r.model_dump()

        route_step = await _run_step(
            incident, "Route", "Traffic-Aware Routing Engine", "shortest_eta_route", _route,
        )
        log.append(route_step)
        route = Route.model_validate(route_step.output)

    # ── Finalize incident ──────────────────────────────────────────────────
    priority = _SEVERITY_TO_PRIORITY[severity]
    updated = await store.update(
        incident.id,
        severity=severity.value,
        priority=priority.value,
        vehicle_type=extract_data.get("vehicle_type"),
        victim_state=extract_data.get("victim_state"),
        status=IncidentStatus.DISPATCHED.value,
        hospital=hospital.model_dump() if hospital else None,
        route=route.model_dump() if route else None,
        agent_log=[s.model_dump() for s in log],
    )
    assert updated is not None
    await manager.broadcast("incident.updated", updated.model_dump(mode="json"))

    # ── Kick off live ambulance tracking along the route ───────────────────
    if updated.route and updated.route.polyline:
        from ...services.tracking import start_tracking

        start_tracking(updated, trip_seconds=30.0)

    return updated
