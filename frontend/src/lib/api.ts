import type {
  EmergencyExtract,
  HotspotPrediction,
  Hospital,
  Incident,
  Route,
  VisionAnalysis,
} from "./types";

const BASE = ""; // proxied via vite

async function http<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + input, {
    ...init,
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => http<{ status: string; ai: Record<string, boolean> }>("/health"),

  listIncidents: () => http<Incident[]>("/api/incidents"),
  getIncident: (id: string) => http<Incident>(`/api/incidents/${id}`),
  stats: () =>
    http<{
      total: number;
      active: number;
      resolved: number;
      by_severity: Record<string, number>;
    }>("/api/incidents/stats"),

  reportIncident: (body: {
    description: string;
    location?: { lat: number; lng: number };
    location_text?: string;
    reporter_phone?: string;
    source?: "voice" | "text" | "vision" | "auto";
  }) =>
    http<Incident>("/api/incidents", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  reportIncidentWithImage: (form: FormData) =>
    http<Incident>("/api/incidents/with-image", {
      method: "POST",
      body: form,
    }),

  extract: (text: string) =>
    http<EmergencyExtract>("/api/incidents/extract", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),

  transcribe: (audio: Blob, filename = "voice.webm") => {
    const fd = new FormData();
    fd.append("audio", audio, filename);
    return http<{
      transcription: { text: string; engine: string; duration_seconds: number };
      emergency: EmergencyExtract | null;
      error?: string;
    }>("/api/voice/transcribe", { method: "POST", body: fd });
  },

  analyzeImage: (file: File) => {
    const fd = new FormData();
    fd.append("image", file);
    return http<VisionAnalysis>("/api/vision/analyze", { method: "POST", body: fd });
  },

  hospitals: (lat: number, lng: number, radius = 7000) =>
    http<Hospital[]>(`/api/maps/hospitals?lat=${lat}&lng=${lng}&radius_m=${radius}`),

  route: (from: { lat: number; lng: number }, to: { lat: number; lng: number }) =>
    http<Route>(
      `/api/maps/route?from_lat=${from.lat}&from_lng=${from.lng}&to_lat=${to.lat}&to_lng=${to.lng}`
    ),

  hotspotGrid: (
    lat: number,
    lng: number,
    radiusKm = 5,
    step = 11,
    hour = new Date().getHours()
  ) =>
    http<HotspotPrediction[]>(
      `/api/hotspots/grid?lat=${lat}&lng=${lng}&radius_km=${radiusKm}&step=${step}&hour=${hour}`
    ),

  sendAlerts: (incident_id: string, phone_numbers: string[], channels: ("sms" | "whatsapp")[]) =>
    http<{ channel: string; to: string; status: string; provider: string }[]>("/api/alerts/send", {
      method: "POST",
      body: JSON.stringify({ incident_id, phone_numbers, channels }),
    }),
};
