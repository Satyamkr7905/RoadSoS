"""Voice ingestion endpoints (audio → text → structured emergency)."""

from __future__ import annotations

from fastapi import APIRouter, File, UploadFile

from ..ai import nlp, voice

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.post("/transcribe")
async def transcribe(audio: UploadFile = File(...)) -> dict:
    data = await audio.read()
    result = await voice.transcribe_audio(data, filename=audio.filename)
    text = (result.text or "").strip()
    if not text or text == "(no speech detected)":
        return {
            "transcription": result.model_dump(mode="json"),
            "emergency": None,
            "error": "Could not transcribe audio. Please speak clearly or type your report.",
        }
    extracted = await nlp.extract_emergency(text)
    return {
        "transcription": result.model_dump(mode="json"),
        "emergency": extracted.model_dump(mode="json"),
    }
