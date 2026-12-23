"""Vision endpoint: upload an image, get YOLO+CNN style analysis."""

from __future__ import annotations

from fastapi import APIRouter, File, UploadFile

from ..ai.vision import analyze_image

router = APIRouter(prefix="/api/vision", tags=["vision"])


@router.post("/analyze")
async def analyze(image: UploadFile = File(...)) -> dict:
    data = await image.read()
    result = await analyze_image(data)
    return result.model_dump()
