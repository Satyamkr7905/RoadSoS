"""Maps + routing endpoints (OSM Overpass + OpenRouteService)."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Query

from ..models.schemas import GeoPoint, Hospital, Route
from ..services.maps import query_hospitals
from ..services.routing import build_route

router = APIRouter(prefix="/api/maps", tags=["maps"])


@router.get("/hospitals", response_model=List[Hospital])
async def hospitals(
    lat: float = Query(...),
    lng: float = Query(...),
    radius_m: int = Query(7000, ge=500, le=30000),
) -> List[Hospital]:
    return await query_hospitals(lat, lng, radius_m)


@router.get("/route", response_model=Route)
async def route(
    from_lat: float, from_lng: float, to_lat: float, to_lng: float
) -> Route:
    origin = GeoPoint(lat=from_lat, lng=from_lng)
    destination = GeoPoint(lat=to_lat, lng=to_lng)
    return await build_route(origin, destination)
