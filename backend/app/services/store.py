"""In-memory + JSON-backed store.

Acts as a stand-in for Firebase Firestore so the platform demos end-to-end
without any cloud credentials. Persists to ``backend/app/data/incidents.json``
between restarts.
"""

from __future__ import annotations

import asyncio
import json
import uuid
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional

from ..models.schemas import Incident, IncidentStatus

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
INCIDENTS_FILE = DATA_DIR / "incidents.json"


class IncidentStore:
    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._incidents: Dict[str, Incident] = {}
        self._load()

    # ── persistence ────────────────────────────────────────────────────────
    def _load(self) -> None:
        if not INCIDENTS_FILE.exists():
            return
        try:
            raw = json.loads(INCIDENTS_FILE.read_text(encoding="utf-8"))
            for item in raw:
                inc = Incident.model_validate(item)
                self._incidents[inc.id] = inc
        except Exception:
            # Corrupt file — start fresh but keep a backup.
            INCIDENTS_FILE.rename(INCIDENTS_FILE.with_suffix(".bak"))

    def _persist(self) -> None:
        payload = [inc.model_dump(mode="json") for inc in self._incidents.values()]
        INCIDENTS_FILE.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    # ── CRUD ───────────────────────────────────────────────────────────────
    async def create(self, incident: Incident) -> Incident:
        async with self._lock:
            self._incidents[incident.id] = incident
            self._persist()
        self._mirror(incident)
        return incident

    async def update(self, incident_id: str, **fields) -> Optional[Incident]:
        async with self._lock:
            inc = self._incidents.get(incident_id)
            if not inc:
                return None
            data = inc.model_dump()
            data.update(fields)
            data["updated_at"] = datetime.utcnow()
            updated = Incident.model_validate(data)
            self._incidents[incident_id] = updated
            self._persist()
        self._mirror(updated)
        return updated

    @staticmethod
    def _mirror(incident: Incident) -> None:
        """Best-effort mirror to Firebase Firestore when configured."""
        try:
            from .firebase import mirror_incident

            mirror_incident(incident)
        except Exception:
            pass

    async def get(self, incident_id: str) -> Optional[Incident]:
        return self._incidents.get(incident_id)

    async def list(self, limit: int = 100) -> List[Incident]:
        items = sorted(
            self._incidents.values(),
            key=lambda i: i.created_at,
            reverse=True,
        )
        return items[:limit]

    async def stats(self) -> dict:
        items = list(self._incidents.values())
        active = [i for i in items if i.status != IncidentStatus.RESOLVED]
        by_severity: dict = {}
        for i in items:
            by_severity[i.severity.value] = by_severity.get(i.severity.value, 0) + 1
        return {
            "total": len(items),
            "active": len(active),
            "resolved": len(items) - len(active),
            "by_severity": by_severity,
        }


def new_incident_id() -> str:
    return f"INC-{uuid.uuid4().hex[:8].upper()}"


store = IncidentStore()
