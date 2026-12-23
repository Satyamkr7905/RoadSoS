"""Live ambulance tracking.

Simulates an ambulance driving along the computed route polyline, updating
the incident's ``ambulance`` field and broadcasting ``ambulance.update``
events over the WebSocket so the dashboard + mobile app can animate it in
real time. Fully local — no Firebase required (but the same events can be
mirrored to Firebase Realtime DB when configured).
"""

from __future__ import annotations

import asyncio
import math
import uuid
from typing import Dict, List, Optional

from ..models.schemas import Ambulance, GeoPoint, Incident, IncidentStatus, Route
from .realtime import manager

# Active simulation tasks keyed by incident id (so we can cancel/restart).
_active: Dict[str, asyncio.Task] = {}


def _haversine_km(a: List[float], b: List[float]) -> float:
    R = 6371.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp = math.radians(b[0] - a[0])
    dl = math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def _route_length_km(poly: List[List[float]]) -> float:
    total = 0.0
    for i in range(1, len(poly)):
        total += _haversine_km(poly[i - 1], poly[i])
    return total


async def _drive(incident_id: str, route: Route, total_seconds: float) -> None:
    """Step a virtual ambulance from origin → scene along the polyline."""
    from .store import store  # local import to avoid cycle

    poly = route.polyline or []
    if len(poly) < 2:
        return

    amb_id = f"AMB-{uuid.uuid4().hex[:5].upper()}"
    total_km = _route_length_km(poly) or route.distance_km or 1.0

    # Precompute cumulative distance at each vertex for smooth interpolation.
    cumulative = [0.0]
    for i in range(1, len(poly)):
        cumulative.append(cumulative[-1] + _haversine_km(poly[i - 1], poly[i]))

    steps = 60  # number of broadcast ticks across the whole trip
    tick = max(total_seconds / steps, 0.4)

    try:
        # Mark en route.
        await store.update(incident_id, status=IncidentStatus.EN_ROUTE.value)
        for s in range(steps + 1):
            frac = s / steps
            target_km = frac * total_km
            # Find the segment containing target_km.
            seg = 1
            while seg < len(cumulative) and cumulative[seg] < target_km:
                seg += 1
            seg = min(seg, len(poly) - 1)
            seg_start_km = cumulative[seg - 1]
            seg_len = max(cumulative[seg] - seg_start_km, 1e-9)
            local = (target_km - seg_start_km) / seg_len
            lat = poly[seg - 1][0] + (poly[seg][0] - poly[seg - 1][0]) * local
            lng = poly[seg - 1][1] + (poly[seg][1] - poly[seg - 1][1]) * local

            remaining_min = round((1 - frac) * route.duration_min, 1)
            status = "on_scene" if frac >= 0.999 else "en_route"
            ambulance = Ambulance(
                id=amb_id,
                location=GeoPoint(lat=lat, lng=lng),
                eta_min=remaining_min,
                status=status,  # type: ignore[arg-type]
            )
            await store.update(incident_id, ambulance=ambulance.model_dump())
            await manager.broadcast(
                "ambulance.update",
                {
                    "incident_id": incident_id,
                    "ambulance": ambulance.model_dump(mode="json"),
                    "progress": round(frac, 3),
                },
            )
            # Best-effort mirror to Firebase Realtime DB when configured.
            try:
                from .firebase import push_ambulance

                push_ambulance(incident_id, ambulance.model_dump(mode="json"))
            except Exception:
                pass
            if frac >= 0.999:
                break
            await asyncio.sleep(tick)

        # Arrived on scene.
        await store.update(incident_id, status=IncidentStatus.ON_SCENE.value)
        updated = await store.get(incident_id)
        if updated:
            await manager.broadcast("incident.updated", updated.model_dump(mode="json"))
    except asyncio.CancelledError:  # pragma: no cover
        raise
    finally:
        _active.pop(incident_id, None)


def start_tracking(incident: Incident, trip_seconds: float = 30.0) -> Optional[str]:
    """Kick off a background tracking task for an incident's route.

    ``trip_seconds`` compresses the real ETA into a demo-friendly duration so
    the ambulance visibly arrives within ~30s instead of real minutes.
    """
    if not incident.route or not incident.route.polyline:
        return None
    # Cancel any existing sim for this incident.
    existing = _active.get(incident.id)
    if existing and not existing.done():
        existing.cancel()
    task = asyncio.create_task(_drive(incident.id, incident.route, trip_seconds))
    _active[incident.id] = task
    return incident.id


def stop_tracking(incident_id: str) -> None:
    task = _active.get(incident_id)
    if task and not task.done():
        task.cancel()
    _active.pop(incident_id, None)
