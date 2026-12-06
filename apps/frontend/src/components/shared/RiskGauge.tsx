import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { cn } from "@/lib/utils";

export type RiskDecision = "Allow" | "Step-up" | "Deny";

export function getRiskDecision(score: number, allowMax = 35, stepUpMax = 70): RiskDecision {
  if (score <= allowMax) return "Allow";
  if (score <= stepUpMax) return "Step-up";
  return "Deny";
}

export function RiskGauge({
  score,
  signals = [],
  allowMax = 35,
  stepUpMax = 70,
  className,
}: {
  score: number;
  signals?: string[];
  allowMax?: number;
  stepUpMax?: number;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const decision = getRiskDecision(clamped, allowMax, stepUpMax);

  const arcRadius = 72;
  const arcLength = Math.PI * arcRadius;
  const dashOffset = arcLength * (1 - clamped / 100);

  const strokeColor =
    decision === "Allow" ? "var(--success)" : decision === "Step-up" ? "var(--warning)" : "var(--danger)";

  const DecisionIcon =
    decision === "Allow" ? ShieldCheck : decision === "Step-up" ? ShieldQuestion : ShieldAlert;

  return (
    <div className={cn("space-y-3", className)}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label={`Risk score ${clamped} out of 100, decision: ${decision}`}
        className="flex flex-col items-center"
      >
        <svg width="184" height="108" viewBox="0 0 184 108" className="overflow-visible">
          <path
            d="M 20 92 A 72 72 0 0 1 164 92"
            fill="none"
            stroke="var(--border)"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 20 92 A 72 72 0 0 1 164 92"
            fill="none"
            stroke={strokeColor}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={arcLength}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 220ms ease-out, stroke 220ms ease-out" }}
          />
          <text
            x="92"
            y="78"
            textAnchor="middle"
            className="fill-foreground text-2xl font-bold tc-tabular"
          >
            {clamped}
          </text>
          <text
            x="92"
            y="95"
            textAnchor="middle"
            className="fill-muted-foreground text-[11px] font-medium uppercase tracking-wider"
          >
            Risk / 100
          </text>
        </svg>

        <div
          className={cn(
            "mt-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold",
            decision === "Allow"
              ? "border-success-border bg-success-bg text-success-foreground"
              : decision === "Step-up"
                ? "border-warning-border bg-warning-bg text-warning-foreground"
                : "border-danger-border bg-danger-bg text-danger-foreground"
          )}
        >
          <DecisionIcon className="size-3.5" aria-hidden="true" />
          <span>Decision: {decision}</span>
        </div>
      </div>

      {signals.length > 0 && (
        <ul className="space-y-1.5 border-t border-border/70 pt-3 text-xs">
          {signals.map((sig, i) => (
            <li key={i} className="flex items-start gap-2 text-muted-foreground">
              <span
                className="mt-1.5 size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: strokeColor }}
                aria-hidden="true"
              />
              <span>{sig}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
