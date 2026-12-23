# RoadSoS — Architecture

## Request lifecycle: from voice to dispatch

```
 user
  │  speaks / types / drops image
  ▼
┌──────────────────────────────────────────────────────────────────┐
│                        React frontend (5173)                     │
│                                                                  │
│  ReportSOS  ──POST /api/incidents──┐                             │
│  VisionLab  ──POST /api/vision/…   │                             │
│  Dashboard  <──ws /ws──────────────┘                             │
└────────────────────────────────────┬─────────────────────────────┘
                                     │
                                     ▼
┌──────────────────────────────────────────────────────────────────┐
│                       FastAPI backend (8000)                     │
│                                                                  │
│  routers/incidents.py                                            │
│      │                                                           │
│      ▼                                                           │
│  ai/agents/crew.py    run_emergency_crew(incident, text, image)  │
│      │                                                           │
│      ├─► 1) Triage Agent   ── ai/nlp.py     (Gemini ▷ rules)     │
│      ├─► 2) Vision Agent   ── ai/vision.py  (YOLOv8 ▷ mock)      │
│      ├─► 3) Dispatch Agent ── ai/nlp.py     (priority + dispatch)│
│      ├─► 4) Hospital Agent ── services/maps.py (Overpass ▷ list) │
│      └─► 5) Route Agent    ── services/routing.py (ORS ▷ haversine)
│      │                                                           │
│      ▼                                                           │
│  services/store.py  (JSON ▷ Firestore-ready)                     │
│      │                                                           │
│      └─► services/realtime.py  ──── broadcasts WS events ───►    │
│                                                                  │
│  routers/alerts.py  ── services/alerts.py (Twilio + WhatsApp)    │
│  routers/hotspots.py ── ai/hotspot.py (XGBoost grid)             │
└──────────────────────────────────────────────────────────────────┘
```

## WebSocket events (pushed to every dashboard)

| Event | Payload |
|---|---|
| `hello` | `{ msg }` (sent on connect) |
| `incident.created` | full `Incident` |
| `incident.updated` | full `Incident` |
| `agent.start` | `{ incident_id, agent, role, action }` |
| `agent.finish` | `{ incident_id, agent, role, action, output, duration_ms }` |

## Severity fusion rule

```
severity = max( nlp_severity, vision_severity )   # by enum order
priority = SEVERITY_TO_PRIORITY[ severity ]
dispatch = "ambulance"                  if MINOR/MODERATE
         | "ambulance + police"         if SEVERE
         | "ambulance + police + fire"  if CRITICAL
hospital_pref = trauma if SEVERE/CRITICAL else general
```

## Hotspot model

Encoder → 9-dim feature vector:
`[traffic_density, rainfall_norm, visibility, hour_sin, hour_cos, road_OH×4]`.

XGBoost binary classifier; the predicted probability is the **risk** value.
Bands: low (< 0.35), medium (< 0.6), high (< 0.8), extreme (≥ 0.8).
