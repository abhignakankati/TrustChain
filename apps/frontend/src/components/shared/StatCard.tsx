import type { ReactNode } from "react";
import { DemoBadge } from "./DemoBadge";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon,
  sparkline,
  isDemo,
  className,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  sparkline?: number[];
  isDemo?: boolean;
  className?: string;
}) {
  const sparkPath = (() => {
    if (!sparkline || sparkline.length < 2) return null;
    const min = Math.min(...sparkline);
    const max = Math.max(...sparkline);
    const range = Math.max(1, max - min);
    const width = 92;
    const height = 28;
    return sparkline
      .map((v, i) => {
        const x = (i / (sparkline.length - 1)) * width;
        const y = height - ((v - min) / range) * (height - 4) - 2;
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  })();

  return (
    <div className={cn("tc-card flex flex-col justify-between gap-3 p-5", className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            {isDemo && <DemoBadge />}
          </div>
          <p className="text-2xl font-semibold tracking-tight text-foreground tc-tabular">{value}</p>
        </div>
        {icon && (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary/60 text-primary">
            {icon}
          </div>
        )}
      </div>

      <div className="flex items-end justify-between gap-3">
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : <span />}
        {sparkPath && (
          <svg
            width="92"
            height="28"
            viewBox="0 0 92 28"
            className="shrink-0 overflow-visible"
            aria-hidden="true"
          >
            <path d={sparkPath} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" />
          </svg>
        )}
      </div>
    </div>
  );
}
