import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { useRealtime } from "../lib/ws";
import { useOfflineQueue } from "../lib/offline";

const NAV = [
  { to: "/", label: "Live Ops", icon: "📡" },
  { to: "/report", label: "Report SOS", icon: "🚨" },
  { to: "/vision", label: "Vision Lab", icon: "🔍" },
  { to: "/hotspots", label: "Hotspots AI", icon: "🔥" },
];

export function AppShell() {
  const [health, setHealth] = useState<{ ai: Record<string, boolean> } | null>(null);
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const { connected } = useRealtime(() => {});
  const { online, pending } = useOfflineQueue();

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {(!online || pending > 0) && (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 chip shadow-card border ${
            !online
              ? "bg-amber-500 text-white border-amber-600"
              : "bg-emerald-500 text-white border-emerald-600"
          }`}
        >
          {!online
            ? `📴 Offline${pending ? ` · ${pending} SOS queued` : ""}`
            : `↻ Syncing ${pending} queued SOS…`}
        </div>
      )}
      {/* Mobile top bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 bg-white/80 backdrop-blur-xl border-b border-slate-200">
        <Link to="/" className="flex items-center gap-2 font-semibold text-slate-900">
          <Logo />
          <span>RoadSoS</span>
        </Link>
        <button
          aria-label="Open menu"
          onClick={() => setOpen((v) => !v)}
          className="rounded-lg p-2 bg-slate-100 border border-slate-200 text-slate-700"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          open ? "block" : "hidden"
        } md:block md:w-64 md:shrink-0 border-r border-slate-200 md:sticky md:top-0 md:h-screen bg-white/70 backdrop-blur-xl`}
      >
        <div className="hidden md:flex items-center gap-2 px-5 pt-6 pb-4">
          <Logo />
          <div>
            <div className="text-base font-semibold leading-tight text-slate-900">RoadSoS</div>
            <div className="text-xs text-slate-500">AI Emergency Response</div>
          </div>
        </div>

        <nav className="px-3 py-3 space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              <span aria-hidden className="text-base">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="px-4 mt-4 space-y-2">
          <div className="text-xs uppercase tracking-wider text-slate-400 px-1">System</div>
          <div className="rounded-xl border border-slate-200 bg-white/80 p-3 text-xs space-y-1.5">
            <StatusRow label="Realtime" ok={connected} okLabel="LIVE" badLabel="reconnect…" />
            <StatusRow label="Gemini" ok={!!health?.ai?.gemini} okLabel="online" badLabel="fallback" />
            <StatusRow label="ORS Routing" ok={!!health?.ai?.openrouteservice} okLabel="online" badLabel="fallback" />
            <StatusRow label="Twilio" ok={!!health?.ai?.twilio} okLabel="online" badLabel="mock" />
            <StatusRow label="WhatsApp" ok={!!health?.ai?.whatsapp} okLabel="online" badLabel="mock" />
          </div>
          <p className="text-[10px] text-slate-400 px-1 pt-2">
            v0.1 • Built for hackathon demo. Gracefully runs without any API keys.
          </p>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 min-w-0">
        <Outlet />
      </main>
    </div>
  );
}

function StatusRow({
  label,
  ok,
  okLabel,
  badLabel,
}: {
  label: string;
  ok: boolean;
  okLabel: string;
  badLabel: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span className={`chip ${ok ? "bg-emerald-500/15 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
        <span
          className={`inline-block w-1.5 h-1.5 rounded-full ${
            ok ? "bg-emerald-400" : "bg-slate-400"
          }`}
        />
        {ok ? okLabel : badLabel}
      </span>
    </div>
  );
}

function Logo() {
  return (
    <div className="relative h-9 w-9 rounded-xl bg-gradient-to-br from-accent-rose via-accent-violet to-accent-cyan grid place-items-center shadow-glow">
      <span className="text-white font-bold">S</span>
      <span className="absolute inset-0 rounded-xl ring-2 ring-rose-400/30 animate-pulseRing pointer-events-none" />
    </div>
  );
}
