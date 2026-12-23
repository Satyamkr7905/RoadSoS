// Shared types — mirrors the backend schemas and the web app's lib/types.ts.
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

export interface Hospital {
  id: string;
  name: string;
  location: GeoPoint;
  distance_km: number;
  is_trauma_center: boolean;
}

export interface Route {
  distance_km: number;
  duration_min: number;
  polyline: number[][];
  engine: string;
}

export interface Ambulance {
  id: string;
  location: GeoPoint;
  eta_min: number;
  status: "available" | "dispatched" | "en_route" | "on_scene";
}

export interface AgentStep {
  agent: string;
  role: string;
  action: string;
  output: Record<string, any>;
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
  source: string;
  agent_log: AgentStep[];
  hospital?: Hospital | null;
  route?: Route | null;
  ambulance?: Ambulance | null;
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

export interface HotspotPrediction {
  lat: number;
  lng: number;
  risk: number;
  label: "low" | "medium" | "high" | "extreme";
}

export interface WsMessage {
  event: string;
  payload: any;
  ts?: string;
}
