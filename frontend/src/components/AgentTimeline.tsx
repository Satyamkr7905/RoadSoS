import type { AgentStep } from "../lib/types";

const AGENT_COLORS: Record<string, string> = {
  Triage: "from-amber-500 to-rose-500",
  Vision: "from-cyan-400 to-violet-500",
  Dispatch: "from-rose-500 to-violet-500",
  Hospital: "from-teal-400 to-cyan-500",
  Route: "from-violet-500 to-fuchsia-500",
};

export function AgentTimeline({
  steps,
  running,
}: {
  steps: AgentStep[];
  running?: { agent: string; role: string; action: string } | null;
}) {
  const items = [...steps];
  if (running) {
    items.push({
      agent: running.agent,
      role: running.role,
      action: running.action,
      output: {},
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      duration_ms: 0,
    });
  }

  if (items.length === 0) {
    return (
      <div className="text-sm text-slate-500 italic">
        Waiting for the multi-agent crew to start…
      </div>
    );
  }

  return (
    <ol className="relative space-y-3 pl-1">
      {items.map((step, idx) => {
        const isLast = idx === items.length - 1;
        const isRunning = running && isLast;
        const color = AGENT_COLORS[step.agent] || "from-slate-500 to-slate-700";
        return (
          <li key={`${step.agent}-${idx}`} className="relative pl-9">
            {!isLast && <span className="absolute left-3 top-6 bottom-[-12px] w-px bg-slate-200" />}
            <span
              className={`absolute left-0 top-0 h-6 w-6 rounded-lg bg-gradient-to-br ${color} grid place-items-center text-xs font-bold shadow-glow`}
            >
              {step.agent[0]}
            </span>
            <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-sm font-medium text-slate-800">
                  {step.agent}{" "}
                  <span className="text-slate-500 font-normal">· {step.role}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {isRunning ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                      working…
                    </span>
                  ) : (
                    `${step.duration_ms}ms`
                  )}
                </div>
              </div>
              <div className="text-xs text-slate-500 mt-0.5 font-mono">{step.action}</div>
              {!isRunning && Object.keys(step.output || {}).length > 0 && (
                <AgentOutput output={step.output} />
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function AgentOutput({ output }: { output: Record<string, any> }) {
  const entries = Object.entries(output).filter(
    ([k, v]) => v !== null && v !== "" && k !== "polyline" && k !== "tags" && k !== "objects"
  );
  if (entries.length === 0) {
    return <div className="mt-2 text-xs text-slate-400">(no extra output)</div>;
  }
  return (
    <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
      {entries.slice(0, 8).map(([k, v]) => (
        <div key={k} className="flex items-center gap-2 min-w-0">
          <span className="text-slate-400">{k}</span>
          <span className="text-slate-700 truncate">
            {typeof v === "object" ? JSON.stringify(v).slice(0, 60) : String(v)}
          </span>
        </div>
      ))}
    </div>
  );
}
