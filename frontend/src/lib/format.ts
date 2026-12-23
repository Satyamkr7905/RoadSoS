import type { Severity, Priority } from "./types";

export const severityColor = (s: Severity): string => {
  switch (s) {
    case "minor":
      return "bg-emerald-500/15 text-emerald-700 border-emerald-400/40";
    case "moderate":
      return "bg-amber-500/15 text-amber-700 border-amber-400/40";
    case "severe":
      return "bg-orange-500/15 text-orange-700 border-orange-400/40";
    case "critical":
      return "bg-rose-500/15 text-rose-700 border-rose-400/40";
  }
};

export const priorityColor = (p: Priority): string => {
  switch (p) {
    case "low":
      return "bg-slate-200 text-slate-600";
    case "medium":
      return "bg-sky-500/15 text-sky-700";
    case "high":
      return "bg-amber-500/15 text-amber-700";
    case "critical":
      return "bg-rose-500/20 text-rose-700";
  }
};

export const formatRelative = (iso: string): string => {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const diff = Math.max(0, now - then);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
};
