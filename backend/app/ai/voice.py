"""Voice-to-text using Faster-Whisper when available, else heuristic fallback."""

from __future__ import annotations

import io
import tempfile
import wave
from pathlib import Path
from typing import Optional

from ..models.schemas import TranscriptionResult

_whisper_model = None


def _try_load_whisper():
    global _whisper_model
    if _whisper_model is not None:
        return _whisper_model
    try:
        from faster_whisper import WhisperModel  # type: ignore

        _whisper_model = WhisperModel("base", device="cpu", compute_type="int8")
        return _whisper_model
    except Exception:
        return None


_MOCK_TEXT = (
    "Bike accident near Whitefield, rider unconscious, "
    "bleeding heavily, need ambulance urgently."
)


async def transcribe_audio(audio_bytes: bytes, filename: Optional[str] = None) -> TranscriptionResult:
    """Transcribe an uploaded audio blob.

    Falls back to a deterministic mock when ``faster-whisper`` is not
    installed, or when decoding fails (common with short / corrupt WebM
    from the browser), so the demo flow never 500s.
    """

    model = _try_load_whisper()
    if model is None:
        return TranscriptionResult(
            text=_MOCK_TEXT,
            engine="mock",
            duration_seconds=0.0,
        )

    if not audio_bytes:
        return TranscriptionResult(
            text="",
            engine="empty-audio",
            duration_seconds=0.0,
        )

    suffix = Path(filename or "audio.wav").suffix or ".wav"
    tmp_path: Optional[str] = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
            tmp.write(audio_bytes)
            tmp_path = tmp.name

        segments, info = model.transcribe(tmp_path, vad_filter=True)
        text = " ".join(s.text.strip() for s in segments).strip()
        return TranscriptionResult(
            text=text or "(no speech detected)",
            language=getattr(info, "language", "en"),
            duration_seconds=float(getattr(info, "duration", 0.0)),
            engine="faster-whisper",
        )
    except Exception:
        # Browser MediaRecorder often sends WebM; decoding can fail without
        # ffmpeg or on very short clips — return mock so the SOS flow continues.
        return TranscriptionResult(
            text=_MOCK_TEXT,
            engine="mock-fallback",
            duration_seconds=0.0,
        )
    finally:
        if tmp_path:
            try:
                Path(tmp_path).unlink(missing_ok=True)
            except OSError:
                pass
