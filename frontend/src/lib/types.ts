export type Severity = "minor" | "moderate" | "severe" | "critical";
export type Priority = "low" | "medium" | "high" | "critical";
export type IncidentStatus =
  | "reported"
  | "analyzing"
  | "dispatched"
  | "en_route"
  | "on_scene"
  | "resolved";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface DetectedObject {
  label: string;
  confidence: number;
  box: number[];
}

export interface VisionAnalysis {
  is_accident: boolean;
  objects: DetectedObject[];
  severity: Severity;
  severity_confidence: number;
  engine: string;
  notes?: string | null;
}

export interface Hospital {
  id: string;
  name: string;
  location: GeoPoint;
  distance_km: number;
  is_trauma_center: boolean;
  tags?: Record<string, unknown>;
}

export interface Route {
  distance_km: number;
  duration_min: number;
  polyline: number[][];
  engine: string;
}

export interface AgentStep {
  agent: string;
  role: string;
  action: string;
  output: Record<string, any>;
  started_at: string;
  finished_at: string;
  duration_ms: number;
}

export interface Incident {
  id: string;
  description: string;
  location?: GeoPoint | null;
  location_text?: string | null;
  severity: Severity;
  priority: Priority;
  status: IncidentStatus;
  vehicle_type?: string | null;
  victim_state?: string | null;
  created_at: string;
  updated_at: string;
  reporter_phone?: string | null;
  source: string;
  agent_log: AgentStep[];
  hospital?: Hospital | null;
  route?: Route | null;
  ambulance?: { id: string; location: GeoPoint; eta_min: number; status: string } | null;
}

export interface HotspotPrediction {
  lat: number;
  lng: number;
  risk: number;
  label: "low" | "medium" | "high" | "extreme";
}

export interface EmergencyExtract {
  emergency_type: string;
  location?: string | null;
  severity: Severity;
  vehicle_type?: string | null;
  victim_state?: string | null;
  confidence: number;
  reasoning?: string | null;
}

export interface WsMessage {
  event: string;
  payload: any;
  ts?: string;
}
