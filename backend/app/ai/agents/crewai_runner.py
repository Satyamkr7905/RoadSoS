"""Optional real CrewAI orchestration for the triage/extraction step.

Enabled only when ALL of the following hold:
  * ``USE_CREWAI=true`` in the environment
  * the ``crewai`` package is installed
  * a Gemini API key is configured (used as the LLM backend via litellm)

When enabled, ``try_extract`` runs a small CrewAI crew (an Emergency Analyst
agent) to produce the structured extraction. On any failure — or when not
enabled — it returns ``None`` and the caller falls back to the existing
Gemini/heuristic extractor, so behaviour is never broken.
"""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Optional

from ...config import get_settings

log = logging.getLogger("roadsos.crewai")

_checked = False
_available = False


def _ensure() -> bool:
    global _checked, _available
    if _checked:
        return _available
    _checked = True
    settings = get_settings()
    if not settings.use_crewai or not settings.gemini_enabled:
        _available = False
        return False
    try:
        import crewai  # type: ignore  # noqa: F401

        # CrewAI uses litellm; point it at Gemini.
        os.environ.setdefault("GEMINI_API_KEY", settings.gemini_api_key)
        _available = True
        log.info("CrewAI orchestration enabled.")
    except Exception as exc:  # noqa: BLE001
        log.warning("CrewAI requested but unavailable (%s); using fallback.", exc)
        _available = False
    return _available


def try_extract(text: str) -> Optional[dict]:
    """Run a CrewAI crew to extract structured emergency info, or None."""
    if not _ensure():
        return None
    try:
        from crewai import Agent, Crew, Task  # type: ignore

        analyst = Agent(
            role="Emergency Triage Analyst",
            goal="Extract structured, accurate emergency details from a report.",
            backstory=(
                "A veteran 112/911 dispatcher who rapidly distils chaotic reports "
                "into precise, structured triage data for responders."
            ),
            llm="gemini/gemini-2.0-flash",
            verbose=False,
            allow_delegation=False,
        )
        task = Task(
            description=(
                "From this emergency report, return ONLY JSON with keys: "
                "emergency_type, location, severity (minor|moderate|severe|critical), "
                "vehicle_type, victim_state, confidence (0..1), reasoning.\n\n"
                f"Report: {text}"
            ),
            expected_output="A single JSON object, no markdown fences.",
            agent=analyst,
        )
        crew = Crew(agents=[analyst], tasks=[task], verbose=False)
        result = crew.kickoff()
        raw = str(getattr(result, "raw", result)).strip()
        raw = re.sub(r"^```(?:json)?|```$", "", raw, flags=re.MULTILINE).strip()
        data = json.loads(raw)
        data["reasoning"] = (data.get("reasoning") or "") + " [CrewAI]"
        return data
    except Exception as exc:  # noqa: BLE001
        log.warning("CrewAI extraction failed (%s); falling back.", exc)
        return None
