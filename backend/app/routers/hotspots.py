"""Accident hotspot prediction endpoints."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Query

from ..ai.hotspot import predict_grid, predict_one
from ..models.schemas import HotspotFeatures, HotspotPrediction

router = APIRouter(prefix="/api/hotspots", tags=["hotspots"])


@router.post("/predict", response_model=HotspotPrediction)
async def predict(features: HotspotFeatures) -> HotspotPrediction:
    return await predict_one(features)


@router.get("/grid", response_model=List[HotspotPrediction])
async def grid(
    lat: float = Query(12.9716),
    lng: float = Query(77.5946),
    radius_km: float = Query(5.0, gt=0, le=25),
    step: int = Query(9, ge=3, le=21),
    hour: int = Query(18, ge=0, le=23),
) -> List[HotspotPrediction]:
    return await predict_grid(lat, lng, radius_km=radius_km, step=step, hour=hour)
