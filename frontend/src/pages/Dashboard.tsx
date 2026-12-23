import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useRealtime } from "../lib/ws";
import type { Incident, WsMessage } from "../lib/types";
import { PageHeader } from "../components/PageHeader";
import { StatCard } from "../components/StatCard";
import { LiveMap } from "../components/LiveMap";
import { IncidentRow } from "../components/IncidentRow";

export function Dashboard() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const list = await api.listIncidents();
    setIncidents(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onMessage = useCallback((msg: WsMessage) => {
    if (msg.event === "incident.created" || msg.event === "incident.updated") {
      setIncidents((prev) => {
        const incoming = msg.payload as Incident;
        const next = prev.filter((i) => i.id !== incoming.id);
        return [incoming, ...next].sort(
          (a, b) => +new Date(b.created_at) - +new Date(a.created_at)
        );
      });
    } else if (msg.event === "ambulance.update") {
      const { incident_id, ambulance } = msg.payload as {
        incident_id: string;
        ambulance: Incident["ambulance"];
      };
      setIncidents((prev) =>
        prev.map((i) =>
          i.id === incident_id
            ? { ...i, ambulance, status: ambulance?.status === "on_scene" ? "on_scene" : "en_route" }
            : i
        )
      );
    }
  }, []);
  useRealtime(onMessage);

  const stats = useMemo(() => {
    const active = incidents.filter((i) => i.status !== "resolved").length;
    const critical = incidents.filter((i) => i.severity === "critical").length;
    const avgEta = incidents
      .filter((i) => i.route)
      .reduce((acc, i, _, arr) => acc + (i.route!.duration_min / arr.length), 0);
    return {
      total: incidents.length,
      active,
      critical,
      avgEta: Number.isFinite(avgEta) ? avgEta : 0,
    };
  }, [incidents]);

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto">
      <PageHeader
        eyebrow="Live Operations"
        title={
          <span>
            Command center for{" "}
            <span className="bg-gradient-to-r from-accent-rose to-accent-cyan bg-clip-text text-transparent">
              road emergencies
            </span>
          </span>
        }
        subtitle="Realtime incidents, autonomous multi-agent triage, smart hospital routing and SMS/WhatsApp dispatch — all from a single AI platform."
        actions={
          <Link to="/report" className="btn-primary">
            🚨 New SOS
          </Link>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="Total incidents" value={stats.total} accent="violet" icon="📊" />
        <StatCard label="Active right now" value={stats.active} accent="rose" hint="awaiting dispatch / en route" icon="🚦" />
        <StatCard label="Critical severity" value={stats.critical} accent="amber" icon="⚠️" />
        <StatCard
          label="Avg dispatch ETA"
          value={stats.avgEta ? `${stats.avgEta.toFixed(1)}m` : "—"}
          accent="cyan"
          hint="ambulance arrival"
          icon="⏱️"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-2 lg:col-span-2 h-[440px] lg:h-[560px] relative">
          <LiveMap incidents={incidents} selectedId={selectedId} onSelect={setSelectedId} />
          <div className="absolute top-4 left-4 z-[400] flex items-center gap-2">
            <span className="chip bg-white/90 text-rose-600 border border-rose-200 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" /> LIVE
            </span>
            <span className="chip bg-white/90 text-slate-700 border border-slate-200">
              {incidents.filter((i) => i.location).length} on map
            </span>
          </div>
        </div>

        <div className="card p-3 lg:p-4 h-[560px] flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900">Incident feed</h2>
            <button onClick={refresh} className="text-xs text-slate-500 hover:text-slate-900">
              ↻ Refresh
            </button>
          </div>
          <div className="overflow-y-auto -mx-1 px-1 space-y-2">
            {loading && (
              <>
                <div className="h-16 rounded-xl shimmer" />
                <div className="h-16 rounded-xl shimmer" />
                <div className="h-16 rounded-xl shimmer" />
              </>
            )}
            {!loading && incidents.length === 0 && (
              <div className="text-sm text-slate-500 italic p-2">
                No incidents yet. Open{" "}
                <Link to="/report" className="text-accent-cyan hover:underline">
                  Report SOS
                </Link>{" "}
                to create one.
              </div>
            )}
            {incidents.map((i) => (
              <IncidentRow key={i.id} incident={i} />
            ))}
          </div>
        </div>
      </div>

      <FeatureShowcase />
    </div>
  );
}

function FeatureShowcase() {
  const features = [
    {
      icon: "🎙️",
      title: "Voice SOS",
      body: "Whisper transcription + Gemini NLP extract location, severity and victim state from a single spoken sentence.",
    },
    {
      icon: "👁️",
      title: "Crash Vision",
      body: "YOLOv8 detects vehicles and people; a severity head classifies the crash as minor → critical.",
    },
    {
      icon: "🤖",
      title: "Autonomous Crew",
      body: "Five agents — Triage, Vision, Dispatch, Hospital, Route — cooperate live with a streamed timeline.",
    },
    {
      icon: "🗺️",
      title: "Smart Routing",
      body: "OSM Overpass finds nearest trauma centers; OpenRouteService computes traffic-aware ETAs.",
    },
    {
      icon: "📡",
      title: "Realtime Ops",
      body: "WebSocket pipeline streams new incidents and agent steps to every dashboard instantly.",
    },
    {
      icon: "🔥",
      title: "Hotspot AI",
      body: "XGBoost-trained risk model predicts dangerous zones from traffic, weather and time-of-day.",
    },
  ];
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold mb-3 text-slate-900">What this platform does</h2>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {features.map((f) => (
          <div key={f.title} className="card p-4">
            <div className="text-2xl">{f.icon}</div>
            <div className="mt-2 font-medium text-slate-800">{f.title}</div>
            <p className="text-sm text-slate-500 mt-1">{f.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
