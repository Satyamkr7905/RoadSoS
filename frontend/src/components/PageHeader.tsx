import { ReactNode } from "react";

interface Props {
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: Props) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
      <div>
        {eyebrow ? (
          <div className="text-xs uppercase tracking-[0.18em] text-accent-cyan/80 mb-1">{eyebrow}</div>
        ) : null}
        <h1 className="text-2xl sm:text-3xl font-semibold leading-tight text-slate-900">{title}</h1>
        {subtitle ? <p className="text-slate-500 mt-1.5 max-w-2xl">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
