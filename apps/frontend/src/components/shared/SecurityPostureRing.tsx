import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PostureCheck {
  id: string;
  label: string;
  passed: boolean;
  hint?: string;
  actionTo?: string;
  actionLabel?: string;
}

export function SecurityPostureRing({
  checks,
  className,
}: {
  checks: PostureCheck[];
  className?: string;
}) {
  const total = Math.max(1, checks.length);
  const passedCount = checks.filter((c) => c.passed).length;
  const score = Math.round((passedCount / total) * 100);

  const size = 108;
  const stroke = 8;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - score / 100);
  const strokeColor = score >= 80 ? "var(--success)" : score >= 50 ? "var(--warning)" : "var(--danger)";

  return (
    <div className={cn("tc-card flex flex-col gap-5 sm:flex-row sm:items-center", className)}>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        aria-label={`Security posture score ${score} percent`}
        className="relative mx-auto flex shrink-0 items-center justify-center sm:mx-0"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--border)" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 220ms ease-out" }}
          />
        </svg>
        <div className="absolute text-center">
          <p className="text-xl font-bold text-foreground tc-tabular">{score}%</p>
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Posture</p>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Security Posture Score</h2>
          <p className="text-xs text-muted-foreground">
            Computed from live on-chain identity, credential expiry, and Zero Trust grant checks.
          </p>
        </div>
        <ul className="space-y-1.5">
          {checks.map((chk) => (
            <li key={chk.id} className="flex items-start gap-2 text-xs">
              {chk.passed ? (
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden="true" />
              )}
              <div>
                <span className={chk.passed ? "text-foreground" : "font-medium text-warning-foreground"}>
                  {chk.label}
                </span>
                {!chk.passed && chk.hint && <p className="text-[11px] text-muted-foreground">{chk.hint}</p>}
                {!chk.passed && chk.actionTo && (
                  <Link
                    to={chk.actionTo}
                    className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    <span>{chk.actionLabel ?? "Review"}</span>
                    <ArrowRight className="size-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
