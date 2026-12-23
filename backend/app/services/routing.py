"""Route generation via OpenRouteService with offline straight-line fallback."""

from __future__ import annotations

import math
from typing import List

import httpx

from ..config import get_settings
from ..models.schemas import GeoPoint, Route


ORS_DRIVING_URL = "https://api.openrouteservice.org/v2/directions/driving-car/geojson"


def _haversine_km(a: GeoPoint, b: GeoPoint) -> float:
    R = 6371.0
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    dp = math.radians(b.lat - a.lat)
    dl = math.radians(b.lng - a.lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def _interpolated_polyline(a: GeoPoint, b: GeoPoint, steps: int = 20) -> List[List[float]]:
    pts: List[List[float]] = []
    for i in range(steps + 1):
        t = i / steps
        pts.append([a.lat + (b.lat - a.lat) * t, a.lng + (b.lng - a.lng) * t])
    return pts


async def build_route(origin: GeoPoint, destination: GeoPoint) -> Route:
    settings = get_settings()
    if settings.ors_enabled:
        try:
            async with httpx.AsyncClient(timeout=15) as client:
                resp = await client.post(
                    ORS_DRIVING_URL,
                    headers={
                        "Authorization": settings.openrouteservice_api_key,
                        "Content-Type": "application/json",
                    },
                    json={
                        "coordinates": [
                            [origin.lng, origin.lat],
                            [destination.lng, destination.lat],
                        ],
                        "instructions": False,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
            feature = data["features"][0]
            coords = feature["geometry"]["coordinates"]
            summary = feature["properties"]["summary"]
            polyline = [[lat, lng] for lng, lat in coords]
            return Route(
                distance_km=round(summary["distance"] / 1000, 2),
                duration_min=round(summary["duration"] / 60, 1),
                polyline=polyline,
                engine="openrouteservice",
            )
        except Exception:
            pass

    # Fallback: straight line, assume 35 km/h ambulance average.
    distance = _haversine_km(origin, destination)
    return Route(
        distance_km=round(distance, 2),
        duration_min=round((distance / 35.0) * 60, 1),
        polyline=_interpolated_polyline(origin, destination),
        engine="mock",
    )
