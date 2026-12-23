import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet.heat";
import { api } from "../lib/api";
import type { HotspotPrediction } from "../lib/types";
import { PageHeader } from "../components/PageHeader";

declare module "leaflet" {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function heatLayer(latlngs: any[], options?: any): any;
}

const CITIES = [
  { name: "Bangalore", lat: 12.9716, lng: 77.5946 },
  { name: "Delhi", lat: 28.6139, lng: 77.209 },
  { name: "Mumbai", lat: 19.076, lng: 72.8777 },
  { name: "Hyderabad", lat: 17.385, lng: 78.4867 },
];

export function Hotspots() {
  const [city, setCity] = useState(CITIES[0]);
  const [hour, setHour] = useState<number>(new Date().getHours());
  const [radius, setRadius] = useState(5);
  const [data, setData] = useState<HotspotPrediction[]>([]);
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const heatRef = useRef<any>(null);
  const markerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [city.lat, city.lng],
      zoom: 12,
      attributionControl: false,
    });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png").addTo(map);
    L.control.attribution({ prefix: "RoadSoS Hotspots · © OpenStreetMap" }).addTo(map);
    markerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    setLoading(true);
    try {
      const grid = await api.hotspotGrid(city.lat, city.lng, radius, 13, hour);
      setData(grid);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, hour, radius]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([city.lat, city.lng], 12, { animate: true });
    if (heatRef.current) {
      map.removeLayer(heatRef.current);
      heatRef.current = null;
    }
    if (markerRef.current) markerRef.current.clearLayers();
    if (data.length === 0) return;

    const points = data.map((d) => [d.lat, d.lng, d.risk] as [number, number, number]);
    heatRef.current = L.heatLayer(points, {
      radius: 28,
      blur: 24,
      maxZoom: 17,
      max: 1.0,
      gradient: {
        0.0: "#22d3ee",
        0.4: "#facc15",
        0.7: "#fb923c",
        1.0: "#ef4444",
      },
    }).addTo(map);

    // Plot only the top 8 extreme zones as circles.
    const top = [...data].sort((a, b) => b.risk - a.risk).slice(0, 8);
    top.forEach((p) => {
      L.circle([p.lat, p.lng], {
        radius: 220,
        color: p.label === "extreme" ? "#ef4444" : "#f59e0b",
        weight: 1,
        fillOpacity: 0.15,
      })
        .bindTooltip(
          `Risk ${(p.risk * 100).toFixed(0)}% · ${p.label}`,
          { direction: "top" }
        )
        .addTo(markerRef.current!);
    });
  }, [data, city]);

  const stats = useMemo(() => {
    if (!data.length) return null;
    const avg = data.reduce((a, b) => a + b.risk, 0) / data.length;
    const extreme = data.filter((d) => d.label === "extreme").length;
    const high = data.filter((d) => d.label === "high").length;
    return { avg, extreme, high };
  }, [data]);

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto">
      <PageHeader
        eyebrow="Hotspot Intelligence"
        title="Predict where accidents will happen"
        subtitle="An XGBoost classifier trained on traffic, weather, visibility, road-type and hour-of-day produces a live risk grid."
      />

      <div className="card p-4 mb-4 grid sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="text-xs text-slate-500">City</label>
          <select
            value={city.name}
            onChange={(e) =>
              setCity(CITIES.find((c) => c.name === e.target.value) || CITIES[0])
            }
            className="mt-1 w-full rounded-lg bg-slate-50 border border-slate-200 text-slate-800 p-2 text-sm"
          >
            {CITIES.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500">Hour ({hour}:00)</label>
          <input
            type="range"
            min={0}
            max={23}
            value={hour}
            onChange={(e) => setHour(parseInt(e.target.value))}
            className="mt-1 w-full"
          />
        </div>
        <div>
          <label className="text-xs text-slate-500">Radius ({radius} km)</label>
          <input
            type="range"
            min={2}
            max={15}
            value={radius}
            onChange={(e) => setRadius(parseInt(e.target.value))}
            className="mt-1 w-full"
          />
        </div>
        <button onClick={load} className="btn-primary" disabled={loading}>
          {loading ? "Predicting…" : "↻ Recompute"}
        </button>
      </div>

      <div className="grid lg:grid-cols-4 gap-4">
        <div className="card p-2 lg:col-span-3 h-[560px]">
          <div ref={containerRef} className="h-full w-full rounded-2xl overflow-hidden" />
        </div>

        <div className="card p-4 space-y-3">
          <h3 className="font-semibold text-slate-900">Insights</h3>
          {stats ? (
            <div className="space-y-2 text-sm">
              <Row k="Avg risk" v={`${(stats.avg * 100).toFixed(1)}%`} />
              <Row k="Extreme zones" v={String(stats.extreme)} />
              <Row k="High-risk zones" v={String(stats.high)} />
              <Row k="Grid points" v={String(data.length)} />
            </div>
          ) : (
            <div className="text-sm text-slate-500">Loading model output…</div>
          )}

          <div className="pt-2">
            <h4 className="text-xs uppercase tracking-wider text-slate-500 mb-2">Legend</h4>
            <div className="h-3 rounded-full" style={{
              background: "linear-gradient(90deg,#22d3ee,#facc15,#fb923c,#ef4444)",
            }} />
            <div className="mt-1 text-[11px] text-slate-500 flex justify-between">
              <span>safe</span>
              <span>moderate</span>
              <span>high</span>
              <span>extreme</span>
            </div>
          </div>

          <p className="text-xs text-slate-400 pt-2 border-t border-slate-200">
            Trained on a 4 000-sample synthetic dataset that mirrors real risk
            drivers. Swap in a real city dataset later — the model interface
            stays the same.
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between border-b border-slate-200 pb-1.5">
      <span className="text-slate-500">{k}</span>
      <span className="text-slate-800 font-medium">{v}</span>
    </div>
  );
}
