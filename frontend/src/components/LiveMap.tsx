import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Incident } from "../lib/types";

// Use CDN-hosted default marker assets so bundlers don't break the icons.
const DEFAULT_ICON = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

L.Marker.prototype.options.icon = DEFAULT_ICON;

function ambulanceIcon() {
  return L.divIcon({
    className: "",
    html: `<div style="display:grid;place-items:center;width:30px;height:30px;border-radius:9999px;background:#ffffff;border:2px solid #8b5cf6;box-shadow:0 2px 10px rgba(139,92,246,0.5);font-size:16px;line-height:1;">🚑</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

function severityIcon(sev: string) {
  const colors: Record<string, string> = {
    minor: "#34d399",
    moderate: "#fbbf24",
    severe: "#fb7185",
    critical: "#ef4444",
  };
  const c = colors[sev] || "#94a3b8";
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:24px;height:24px;">
      <div style="position:absolute;inset:0;border-radius:9999px;background:${c};opacity:.45;animation:pulseRing 2s ease-out infinite;"></div>
      <div style="position:absolute;inset:6px;border-radius:9999px;background:${c};box-shadow:0 0 12px ${c};"></div>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

interface Props {
  incidents: Incident[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  center?: [number, number];
  zoom?: number;
  height?: string;
}

export function LiveMap({
  incidents,
  selectedId,
  onSelect,
  center = [12.9716, 77.5946],
  zoom = 12,
  height = "100%",
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
      attributionControl: false,
    });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      maxZoom: 19,
    }).addTo(map);
    L.control.attribution({ prefix: "RoadSoS · © OpenStreetMap" }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const points = useMemo(
    () => incidents.filter((i) => i.location && Number.isFinite(i.location.lat)),
    [incidents]
  );

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    points.forEach((incident) => {
      const loc = incident.location!;
      const marker = L.marker([loc.lat, loc.lng], {
        icon: severityIcon(incident.severity),
      });
      marker.bindTooltip(
        `<b>${incident.id}</b> · ${incident.severity}<br/>${incident.description.slice(0, 80)}`,
        { direction: "top", offset: [0, -8] }
      );
      marker.on("click", () => onSelect?.(incident.id));
      marker.addTo(layer);

      if (incident.hospital) {
        const hosp = incident.hospital;
        L.circleMarker([hosp.location.lat, hosp.location.lng], {
          radius: 6,
          color: "#22d3ee",
          fillColor: "#22d3ee",
          fillOpacity: 0.7,
          weight: 2,
        })
          .bindTooltip(`🏥 ${hosp.name} (${hosp.distance_km} km)`, { direction: "top" })
          .addTo(layer);
      }

      if (incident.route?.polyline?.length) {
        L.polyline(incident.route.polyline as [number, number][], {
          color: "#8b5cf6",
          weight: 4,
          opacity: 0.85,
          dashArray: incident.id === selectedId ? undefined : "6,8",
        }).addTo(layer);
      }

      if (incident.ambulance?.location) {
        const amb = incident.ambulance;
        L.marker([amb.location.lat, amb.location.lng], { icon: ambulanceIcon(), zIndexOffset: 1000 })
          .bindTooltip(
            `🚑 ${amb.id} · ${amb.status.replace("_", " ")}${
              amb.eta_min ? ` · ETA ${amb.eta_min}m` : ""
            }`,
            { direction: "top", offset: [0, -10] }
          )
          .addTo(layer);
      }
    });

    if (points.length > 0) {
      const bounds = L.latLngBounds(points.map((p) => [p.location!.lat, p.location!.lng]));
      if (selectedId) {
        const sel = points.find((i) => i.id === selectedId);
        if (sel) map.setView([sel.location!.lat, sel.location!.lng], Math.max(map.getZoom(), 13));
      } else {
        map.fitBounds(bounds.pad(0.3), { animate: true, maxZoom: 14 });
      }
    }
  }, [points, selectedId, onSelect]);

  return <div ref={containerRef} style={{ height, width: "100%" }} className="rounded-2xl overflow-hidden" />;
}
