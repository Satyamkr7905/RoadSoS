"""Hospital discovery via OpenStreetMap Overpass API with offline fallback."""

from __future__ import annotations

import math
from typing import List, Optional

import httpx

from ..models.schemas import GeoPoint, Hospital

OVERPASS_URL = "https://overpass-api.de/api/interpreter"


def _haversine_km(a: GeoPoint, b: GeoPoint) -> float:
    R = 6371.0
    p1 = math.radians(a.lat)
    p2 = math.radians(b.lat)
    dp = math.radians(b.lat - a.lat)
    dl = math.radians(b.lng - a.lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


# Curated fallback list (Bangalore + Delhi + Mumbai trauma centres) so the
# demo always returns a hospital, even when Overpass is rate-limited.
_FALLBACK_HOSPITALS = [
    {"id": "fb-blr-1", "name": "Manipal Hospital Whitefield", "lat": 12.9698, "lng": 77.7500, "trauma": True},
    {"id": "fb-blr-2", "name": "Fortis Hospital Bannerghatta", "lat": 12.8929, "lng": 77.5979, "trauma": True},
    {"id": "fb-blr-3", "name": "Apollo Hospital Bangalore", "lat": 12.9716, "lng": 77.5946, "trauma": True},
    {"id": "fb-blr-4", "name": "Narayana Health City", "lat": 12.8071, "lng": 77.6850, "trauma": True},
    {"id": "fb-del-1", "name": "AIIMS Delhi", "lat": 28.5672, "lng": 77.2100, "trauma": True},
    {"id": "fb-del-2", "name": "Safdarjung Hospital", "lat": 28.5689, "lng": 77.2076, "trauma": True},
    {"id": "fb-mum-1", "name": "KEM Hospital Mumbai", "lat": 19.0090, "lng": 72.8421, "trauma": True},
]


async def query_hospitals(lat: float, lng: float, radius_m: int = 7000) -> List[Hospital]:
    query = (
        f"[out:json][timeout:15];"
        f"(node[\"amenity\"=\"hospital\"](around:{radius_m},{lat},{lng});"
        f"way[\"amenity\"=\"hospital\"](around:{radius_m},{lat},{lng}););"
        f"out center;"
    )
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.post(OVERPASS_URL, data={"data": query})
            resp.raise_for_status()
            data = resp.json()
    except Exception:
        data = {"elements": []}

    origin = GeoPoint(lat=lat, lng=lng)
    hospitals: List[Hospital] = []
    for el in data.get("elements", []):
        h_lat = el.get("lat") or (el.get("center") or {}).get("lat")
        h_lng = el.get("lon") or (el.get("center") or {}).get("lon")
        if h_lat is None or h_lng is None:
            continue
        tags = el.get("tags") or {}
        loc = GeoPoint(lat=h_lat, lng=h_lng)
        emergency = tags.get("emergency") == "yes" or "trauma" in (tags.get("healthcare:speciality") or "").lower()
        hospitals.append(
            Hospital(
                id=str(el.get("id")),
                name=tags.get("name") or "Unnamed Hospital",
                location=loc,
                distance_km=round(_haversine_km(origin, loc), 2),
                is_trauma_center=bool(emergency),
                tags=tags,
            )
        )

    if not hospitals:
        for fb in _FALLBACK_HOSPITALS:
            loc = GeoPoint(lat=fb["lat"], lng=fb["lng"])
            hospitals.append(
                Hospital(
                    id=fb["id"],
                    name=fb["name"],
                    location=loc,
                    distance_km=round(_haversine_km(origin, loc), 2),
                    is_trauma_center=fb["trauma"],
                    tags={"source": "fallback"},
                )
            )

    hospitals.sort(key=lambda h: h.distance_km)
    return hospitals


async def find_nearest_hospital(lat: float, lng: float, trauma_preferred: bool = False) -> Optional[Hospital]:
    hospitals = await query_hospitals(lat, lng)
    if not hospitals:
        return None
    if trauma_preferred:
        trauma = [h for h in hospitals if h.is_trauma_center]
        if trauma:
            return trauma[0]
    return hospitals[0]
