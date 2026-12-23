"""NLP layer: Gemini-powered emergency extraction with rule-based fallback."""

from __future__ import annotations

import json
import re
from typing import Optional

from ..config import get_settings
from ..models.schemas import EmergencyExtract, Severity

# ── Heuristics used for fallback and to enrich Gemini output ───────────────
_CRITICAL_TERMS = (
    "unconscious", "bleeding heavily", "not breathing", "trapped",
    "fatal", "no pulse", "head injury", "spinal",
)
_SEVERE_TERMS = ("severe", "major", "fracture", "broken", "crushed", "fire", "rollover")
_MODERATE_TERMS = ("hit", "collision", "crash", "accident", "injury")
_MINOR_TERMS = ("scratch", "minor", "small", "slow", "stopped")

_VEHICLE_TERMS = ("bike", "motorcycle", "scooter", "car", "truck", "lorry", "bus",
                  "auto", "rickshaw", "cyclist", "pedestrian", "van", "tractor")

_LOCATION_PREPOSITIONS = ("near", "at", "on", "in", "next to", "around", "by")


def _heuristic_severity(text: str) -> Severity:
    t = text.lower()
    if any(k in t for k in _CRITICAL_TERMS):
        return Severity.CRITICAL
    if any(k in t for k in _SEVERE_TERMS):
        return Severity.SEVERE
    if any(k in t for k in _MINOR_TERMS):
        return Severity.MINOR
    if any(k in t for k in _MODERATE_TERMS):
        return Severity.MODERATE
    return Severity.MODERATE


def _heuristic_vehicle(text: str) -> Optional[str]:
    t = text.lower()
    for v in _VEHICLE_TERMS:
        if v in t:
            return v
    return None


def _heuristic_location(text: str) -> Optional[str]:
    for prep in _LOCATION_PREPOSITIONS:
        m = re.search(rf"\b{prep}\s+([A-Z][\w\-\s]{{2,40}})", text)
        if m:
            return m.group(1).strip(" .,!")
    # Fallback: capture last capitalized phrase
    m = re.search(r"([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*)\b", text)
    return m.group(1) if m else None


def _heuristic_victim_state(text: str) -> Optional[str]:
    t = text.lower()
    if "unconscious" in t:
        return "unconscious"
    if "bleeding" in t:
        return "bleeding"
    if "trapped" in t:
        return "trapped"
    if "breathing" in t:
        return "breathing difficulty"
    return None


def _heuristic_emergency_type(text: str) -> str:
    t = text.lower()
    if "fire" in t:
        return "vehicle fire"
    if "rollover" in t:
        return "rollover"
    if any(v in t for v in ("bike", "motorcycle", "scooter")):
        return "two-wheeler accident"
    if "truck" in t or "lorry" in t:
        return "heavy-vehicle accident"
    if "pedestrian" in t:
        return "pedestrian collision"
    return "road accident"


def _fallback_extract(text: str) -> EmergencyExtract:
    severity = _heuristic_severity(text)
    return EmergencyExtract(
        emergency_type=_heuristic_emergency_type(text),
        location=_heuristic_location(text),
        severity=severity,
        vehicle_type=_heuristic_vehicle(text),
        victim_state=_heuristic_victim_state(text),
        confidence=0.65,
        reasoning="Rule-based extraction (Gemini API key not configured).",
    )


# ── Gemini integration (optional) ──────────────────────────────────────────
def _try_gemini(text: str) -> Optional[EmergencyExtract]:
    settings = get_settings()
    if not settings.gemini_enabled:
        return None
    try:
        import google.generativeai as genai  # type: ignore

        genai.configure(api_key=settings.gemini_api_key)
        model = genai.GenerativeModel("gemini-2.0-flash")

        prompt = (
            "You are an emergency dispatch AI. Read the report and return JSON "
            "with keys: emergency_type, location, severity (one of "
            "[minor, moderate, severe, critical]), vehicle_type, victim_state, "
            "confidence (0..1), reasoning. Only JSON, no markdown.\n\n"
            f"Report: {text}"
        )
        resp = model.generate_content(prompt)
        raw = resp.text.strip()
        # Strip code fences if any
        raw = re.sub(r"^```(?:json)?|```$", "", raw, flags=re.MULTILINE).strip()
        data = json.loads(raw)
        # Coerce severity
        sev = str(data.get("severity", "moderate")).lower()
        if sev not in Severity._value2member_map_:
            sev = "moderate"
        return EmergencyExtract(
            emergency_type=str(data.get("emergency_type") or "road accident"),
            location=data.get("location"),
            severity=Severity(sev),
            vehicle_type=data.get("vehicle_type"),
            victim_state=data.get("victim_state"),
            confidence=float(data.get("confidence") or 0.85),
            reasoning=data.get("reasoning") or "Extracted by Gemini.",
        )
    except Exception as exc:  # noqa: BLE001
        err = str(exc).lower()
        if "429" in err or "quota" in err or "rate" in err:
            note = "Gemini quota reached — using built-in keyword extraction."
        else:
            note = "Gemini unavailable — using built-in keyword extraction."
        return EmergencyExtract(
            **_fallback_extract(text).model_dump() | {"reasoning": note},
        )


async def extract_emergency(text: str) -> EmergencyExtract:
    """Extract structured emergency info from free-form text."""
    gemini = _try_gemini(text)
    if gemini is not None:
        return gemini
    return _fallback_extract(text)


async def reason_dispatch(vision_summary: dict, severity: Severity) -> dict:
    """Produce a dispatch recommendation. Mirrors the spec's Gemini prompt."""

    base_priority = {
        Severity.MINOR: "low",
        Severity.MODERATE: "medium",
        Severity.SEVERE: "high",
        Severity.CRITICAL: "critical",
    }[severity]

    dispatch = "ambulance"
    if severity in (Severity.SEVERE, Severity.CRITICAL):
        dispatch = "ambulance + police"
    if severity == Severity.CRITICAL:
        dispatch = "ambulance + police + fire"

    hospital_type = "trauma center" if severity in (Severity.SEVERE, Severity.CRITICAL) else "general hospital"

    return {
        "priority": base_priority,
        "dispatch": dispatch,
        "hospital_type": hospital_type,
        "summary": (
            f"Vision detected: {', '.join(o['label'] for o in vision_summary.get('objects', [])) or 'no objects'}. "
            f"Severity={severity.value}. Recommended: dispatch {dispatch} to nearest {hospital_type}."
        ),
    }
