import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../lib/api";
import { useRealtime } from "../lib/ws";
import type { Incident, WsMessage } from "../lib/types";
import { PageHeader } from "../components/PageHeader";
import { LiveMap } from "../components/LiveMap";
import { AgentTimeline } from "../components/AgentTimeline";
import { severityColor, priorityColor, formatRelative } from "../lib/format";

export function IncidentDetail() {
  const { id } = useParams();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [running, setRunning] = useState<
    { agent: string; role: string; action: string } | null
  >(null);
  const [phones, setPhones] = useState("");
  const [alertResults, setAlertResults] = useState<any[] | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const inc = await api.getIncident(id);
      setIncident(inc);
    } catch {
      setIncident(null);
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onMessage = useCallback(
    (msg: WsMessage) => {
      if (!incident) return;
      if (msg.event === "agent.start" && msg.payload.incident_id === incident.id) {
        setRunning({
          agent: msg.payload.agent,
          role: msg.payload.role,
          action: msg.payload.action,
        });
      } else if (msg.event === "agent.finish" && msg.payload.incident_id === incident.id) {
        setRunning(null);
        refresh();
      } else if (msg.event === "incident.updated" && msg.payload.id === incident.id) {
        setIncident(msg.payload);
      } else if (
        msg.event === "ambulance.update" &&
        msg.payload.incident_id === incident.id
      ) {
        setIncident((prev) =>
          prev
            ? {
                ...prev,
                ambulance: msg.payload.ambulance,
                status:
                  msg.payload.ambulance?.status === "on_scene"
                    ? "on_scene"
                    : "en_route",
              }
            : prev
        );
      }
    },
    [incident, refresh]
  );
  useRealtime(onMessage);

  if (!incident) {
    return (
      <div className="px-4 sm:px-6 lg:px-8 py-6">
        <div className="card p-6">Loading incident…</div>
      </div>
    );
  }

  async function sendAlerts(channels: ("sms" | "whatsapp")[]) {
    const list = phones
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 0) {
      setAlertResults([{ status: "error: no phone numbers entered" } as any]);
      return;
    }
    if (!incident) return;
    const res = await api.sendAlerts(incident.id, list, channels);
    setAlertResults(res);
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto">
      <PageHeader
        eyebrow={`Incident ${incident.id}`}
        title={incident.description}
        subtitle={
          <span className="text-slate-500">
            Reported {formatRelative(incident.created_at)} · source: {incident.source}
          </span>
        }
        actions={
          <Link to="/" className="btn-ghost">
            ← Back to dashboard
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <span className={`chip border ${severityColor(incident.severity)}`}>{incident.severity}</span>
        <span className={`chip ${priorityColor(incident.priority)}`}>P · {incident.priority}</span>
        <span className="chip bg-slate-100 text-slate-600">{incident.status.replace("_", " ")}</span>
        {incident.vehicle_type ? (
          <span className="chip bg-slate-100 text-slate-600">🚗 {incident.vehicle_type}</span>
        ) : null}
        {incident.victim_state ? (
          <span className="chip bg-rose-500/15 text-rose-700">⚕️ {incident.victim_state}</span>
        ) : null}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-2 lg:col-span-2 h-[420px]">
          <LiveMap
            incidents={[incident]}
            selectedId={incident.id}
            height="100%"
          />
        </div>

        <div className="card p-4 space-y-3">
          <h3 className="font-semibold text-slate-900">Dispatch summary</h3>
          {incident.hospital ? (
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3">
              <div className="text-xs uppercase tracking-wider text-cyan-700">Hospital</div>
              <div className="font-medium text-slate-800">{incident.hospital.name}</div>
              <div className="text-sm text-slate-500">
                {incident.hospital.distance_km} km away
                {incident.hospital.is_trauma_center ? " · trauma center" : ""}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 italic">No hospital assigned yet.</p>
          )}

          {incident.route ? (
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
              <div className="text-xs uppercase tracking-wider text-violet-700">Route</div>
              <div className="font-medium text-slate-800">
                {incident.route.distance_km} km · ETA {incident.route.duration_min} min
              </div>
              <div className="text-xs text-slate-500">engine: {incident.route.engine}</div>
            </div>
          ) : null}

          {incident.ambulance ? (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3">
              <div className="flex items-center justify-between">
                <div className="text-xs uppercase tracking-wider text-rose-600">
                  🚑 Ambulance {incident.ambulance.id}
                </div>
                {incident.ambulance.status !== "on_scene" && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-rose-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                    live
                  </span>
                )}
              </div>
              <div className="font-medium text-slate-800">
                {incident.ambulance.status === "on_scene"
                  ? "Arrived on scene ✓"
                  : `ETA ${incident.ambulance.eta_min} min`}
              </div>
              <div className="text-xs text-slate-500 capitalize">
                {incident.ambulance.status.replace("_", " ")}
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs uppercase tracking-wider text-slate-500 mb-1">
              Notify next-of-kin
            </div>
            <input
              value={phones}
              onChange={(e) => setPhones(e.target.value)}
              placeholder="7033688853 or +917033688853"
              className="w-full rounded-lg bg-white border border-slate-200 text-slate-800 placeholder:text-slate-400 px-2 py-1.5 text-sm"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              10-digit numbers auto-get +91. Twilio trial accounts must verify the number first.
            </p>
            <div className="flex flex-wrap gap-2 mt-2">
              <button className="btn-ghost text-xs" onClick={() => sendAlerts(["sms"])}>
                📱 SMS via Twilio
              </button>
              <button className="btn-ghost text-xs" onClick={() => sendAlerts(["whatsapp"])}>
                💬 WhatsApp
              </button>
              <button
                className="btn-ghost text-xs"
                onClick={() => sendAlerts(["sms", "whatsapp"])}
              >
                Both
              </button>
            </div>
            {alertResults && (
              <div className="mt-2 text-xs space-y-1">
                {alertResults.map((r, i) => (
                  <div key={i} className="font-mono text-slate-600">
                    {r.channel} · {r.to} · <span className="text-cyan-700">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <section className="card p-5 mt-4">
        <h3 className="font-semibold mb-3 text-slate-900">Multi-Agent Crew Timeline</h3>
        <AgentTimeline steps={incident.agent_log || []} running={running} />
      </section>
    </div>
  );
}
