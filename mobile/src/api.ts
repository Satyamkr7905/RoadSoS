import { API_BASE } from "./config";
import type { EmergencyExtract, HotspotPrediction, Incident } from "./types";

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API_BASE + path, {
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
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => http<{ status: string; ai: Record<string, boolean> }>("/health"),

  listIncidents: () => http<Incident[]>("/api/incidents"),
  getIncident: (id: string) => http<Incident>(`/api/incidents/${id}`),

  reportIncident: (body: {
    description: string;
    location?: { lat: number; lng: number };
    location_text?: string;
    reporter_phone?: string;
    source?: "voice" | "text" | "vision" | "auto";
  }) => http<Incident>("/api/incidents", { method: "POST", body: JSON.stringify(body) }),

  extract: (text: string) =>
    http<EmergencyExtract>("/api/incidents/extract", {
      method: "POST",
      body: JSON.stringify({ text }),
    }),

  transcribe: (uri: string) => {
    const fd = new FormData();
    // React Native FormData file shape.
    fd.append("audio", {
      uri,
      name: "voice.m4a",
      type: "audio/m4a",
    } as any);
    return http<{
      transcription: { text: string; engine: string };
      emergency: EmergencyExtract;
    }>("/api/voice/transcribe", { method: "POST", body: fd });
  },

  hotspotGrid: (lat: number, lng: number, radiusKm = 5, step = 11, hour = new Date().getHours()) =>
    http<HotspotPrediction[]>(
      `/api/hotspots/grid?lat=${lat}&lng=${lng}&radius_km=${radiusKm}&step=${step}&hour=${hour}`
    ),

  sendAlerts: (incident_id: string, phone_numbers: string[], channels: ("sms" | "whatsapp")[]) =>
    http("/api/alerts/send", {
      method: "POST",
      body: JSON.stringify({ incident_id, phone_numbers, channels }),
    }),
};
