import { ReactNode } from "react";

interface Props {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: "rose" | "violet" | "cyan" | "amber" | "teal";
  icon?: ReactNode;
}

const ACCENT: Record<NonNullable<Props["accent"]>, string> = {
  rose: "from-rose-500/30 to-rose-500/0",
  violet: "from-violet-500/30 to-violet-500/0",
  cyan: "from-cyan-500/30 to-cyan-500/0",
  amber: "from-amber-500/30 to-amber-500/0",
  teal: "from-teal-500/30 to-teal-500/0",
};

export function StatCard({ label, value, hint, accent = "violet", icon }: Props) {
  return (
    <div className="card relative overflow-hidden p-4">
      <div className={`absolute -top-12 -right-12 h-32 w-32 rounded-full bg-gradient-to-br ${ACCENT[accent]} blur-2xl`} />
      <div className="relative">
        <div className="flex items-center justify-between">
          <div className="text-xs uppercase tracking-wider text-slate-500">{label}</div>
          {icon ? <div className="text-slate-400">{icon}</div> : null}
        </div>
        <div className="mt-1 text-3xl font-semibold text-slate-900">{value}</div>
        {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
      </div>
    </div>
  );
}
