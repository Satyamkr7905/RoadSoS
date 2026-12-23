"""Pydantic schemas shared across the API surface."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


# ── Common ──────────────────────────────────────────────────────────────────
class GeoPoint(BaseModel):
    lat: float = Field(..., ge=-90, le=90)
    lng: float = Field(..., ge=-180, le=180)


class Severity(str, Enum):
    MINOR = "minor"
    MODERATE = "moderate"
    SEVERE = "severe"
    CRITICAL = "critical"


class Priority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


# ── Incident lifecycle ──────────────────────────────────────────────────────
class IncidentStatus(str, Enum):
    REPORTED = "reported"
    ANALYZING = "analyzing"
    DISPATCHED = "dispatched"
    EN_ROUTE = "en_route"
    ON_SCENE = "on_scene"
    RESOLVED = "resolved"


class IncidentCreate(BaseModel):
    description: str = Field(..., min_length=2)
    location: Optional[GeoPoint] = None
    location_text: Optional[str] = None
    reporter_phone: Optional[str] = None
    source: Literal["voice", "text", "vision", "auto"] = "text"


class Incident(BaseModel):
    id: str
    description: str
    location: Optional[GeoPoint] = None
    location_text: Optional[str] = None
    severity: Severity = Severity.MODERATE
    priority: Priority = Priority.MEDIUM
    status: IncidentStatus = IncidentStatus.REPORTED
    vehicle_type: Optional[str] = None
    victim_state: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    reporter_phone: Optional[str] = None
    source: str = "text"
    agent_log: List["AgentStep"] = Field(default_factory=list)
    hospital: Optional["Hospital"] = None
    route: Optional["Route"] = None
    ambulance: Optional["Ambulance"] = None


# ── Voice & NLP ─────────────────────────────────────────────────────────────
class TranscriptionResult(BaseModel):
    text: str
    language: str = "en"
    duration_seconds: float = 0.0
    engine: str = "mock"


class EmergencyExtract(BaseModel):
    emergency_type: str = "unknown"
    location: Optional[str] = None
    severity: Severity = Severity.MODERATE
    vehicle_type: Optional[str] = None
    victim_state: Optional[str] = None
    confidence: float = 0.5
    reasoning: Optional[str] = None


# ── Vision ──────────────────────────────────────────────────────────────────
class DetectedObject(BaseModel):
    label: str
    confidence: float
    box: List[float] = Field(default_factory=list)  # [x1,y1,x2,y2]


class VisionAnalysis(BaseModel):
    is_accident: bool
    objects: List[DetectedObject] = Field(default_factory=list)
    severity: Severity = Severity.MODERATE
    severity_confidence: float = 0.0
    engine: str = "mock"
    notes: Optional[str] = None


# ── Multi-agent reasoning ───────────────────────────────────────────────────
class AgentStep(BaseModel):
    agent: str
    role: str
    action: str
    output: dict = Field(default_factory=dict)
    started_at: datetime
    finished_at: datetime
    duration_ms: int = 0


# ── Hospitals & routing ─────────────────────────────────────────────────────
class Hospital(BaseModel):
    id: str
    name: str
    location: GeoPoint
    distance_km: float
    is_trauma_center: bool = False
    tags: dict = Field(default_factory=dict)


class Route(BaseModel):
    distance_km: float
    duration_min: float
    polyline: List[List[float]] = Field(default_factory=list)  # [[lat,lng], ...]
    engine: str = "mock"


class Ambulance(BaseModel):
    id: str
    location: GeoPoint
    eta_min: float
    status: Literal["available", "dispatched", "en_route", "on_scene"] = "dispatched"


# ── Hotspots ────────────────────────────────────────────────────────────────
class HotspotFeatures(BaseModel):
    lat: float
    lng: float
    traffic_density: float = Field(0.5, ge=0, le=1)
    rainfall_mm: float = 0.0
    road_type: Literal["highway", "arterial", "residential", "intersection"] = "arterial"
    visibility: float = Field(1.0, ge=0, le=1)
    hour_of_day: int = Field(12, ge=0, le=23)


class HotspotPrediction(BaseModel):
    lat: float
    lng: float
    risk: float = Field(..., ge=0, le=1)
    label: Literal["low", "medium", "high", "extreme"] = "low"


# ── Alerts ──────────────────────────────────────────────────────────────────
class AlertRequest(BaseModel):
    incident_id: str
    phone_numbers: List[str] = Field(default_factory=list)
    channels: List[Literal["sms", "whatsapp"]] = Field(default_factory=lambda: ["sms"])


class AlertResult(BaseModel):
    channel: str
    to: str
    status: str
    provider: str
    message_sid: Optional[str] = None


# Resolve forward refs
Incident.model_rebuild()
