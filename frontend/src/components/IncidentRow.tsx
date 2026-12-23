import { Link } from "react-router-dom";
import type { Incident } from "../lib/types";
import { formatRelative, priorityColor, severityColor } from "../lib/format";

export function IncidentRow({ incident }: { incident: Incident }) {
  return (
    <Link
      to={`/incidents/${incident.id}`}
      className="group block rounded-xl border border-slate-200 bg-white/70 hover:bg-white transition-colors p-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-xs text-slate-500">{incident.id}</span>
            <span className={`chip border ${severityColor(incident.severity)}`}>{incident.severity}</span>
            <span className={`chip ${priorityColor(incident.priority)}`}>P · {incident.priority}</span>
            <span className="chip bg-slate-100 text-slate-600">{incident.status.replace("_", " ")}</span>
          </div>
          <p className="mt-1.5 truncate text-sm text-slate-700">{incident.description}</p>
          <div className="mt-1 text-xs text-slate-500 flex items-center gap-2 flex-wrap">
            <span>{formatRelative(incident.created_at)}</span>
            {incident.location_text ? <span>· {incident.location_text}</span> : null}
            {incident.hospital ? (
              <span>· → {incident.hospital.name}</span>
            ) : null}
            {incident.route ? (
              <span>· ETA {incident.route.duration_min}m / {incident.route.distance_km}km</span>
            ) : null}
          </div>
        </div>
        <div className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400">&rsaquo;</div>
      </div>
    </Link>
  );
}
