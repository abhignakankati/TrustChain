import { useEffect, useState } from "react";
import { AlertTriangle, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

function formatRemaining(ms: number): string {
  if (ms <= 0) return "Expired";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${secs.toString().padStart(2, "0")}s`;
}

export function Countdown({
  expiresAt,
  warningMinutes = 15,
  className,
}: {
  expiresAt: string | null;
  warningMinutes?: number;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) {
    return <span className={cn("text-xs text-muted-foreground", className)}>No expiry</span>;
  }

  const remainingMs = new Date(expiresAt).getTime() - now;
  const expired = remainingMs <= 0;
  const warning = !expired && remainingMs <= warningMinutes * 60_000;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium tc-tabular",
        expired
          ? "text-danger-foreground"
          : warning
            ? "text-warning-foreground"
            : "text-foreground",
        className
      )}
    >
      {warning ? (
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      )}
      <span>{formatRemaining(remainingMs)}</span>
    </span>
  );
}

export function ExpiryRing({
  issuedAt,
  expiresAt,
  size = 52,
  warningMinutes = 15,
  label,
  className,
}: {
  issuedAt?: string;
  expiresAt: string | null;
  size?: number;
  warningMinutes?: number;
  label?: string;
  className?: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  if (!expiresAt) {
    return (
      <div className={cn("inline-flex items-center gap-2", className)} aria-label="Permanent — does not expire">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--success)"
            strokeWidth={stroke}
            strokeOpacity={0.3}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--success)"
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={0}
            strokeLinecap="round"
          />
        </svg>
        {label && <span className="text-xs text-muted-foreground">{label}</span>}
      </div>
    );
  }

  const endMs = new Date(expiresAt).getTime();
  const startMs = issuedAt ? new Date(issuedAt).getTime() : endMs - 24 * 3600_000;
  const total = Math.max(1, endMs - startMs);
  const remaining = Math.max(0, endMs - now);
  const ratio = Math.min(1, Math.max(0, remaining / total));
  const dashOffset = circumference * (1 - ratio);

  const expired = remaining <= 0;
  const warning = !expired && remaining <= warningMinutes * 60_000;
  const color = expired ? "var(--danger)" : warning ? "var(--warning)" : "var(--primary)";

  return (
    <div
      className={cn("inline-flex items-center gap-2.5", className)}
      aria-label={`Time remaining: ${formatRemaining(remaining)}`}
    >
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 220ms ease-out" }}
          />
        </svg>
        <span className="absolute text-[10px] font-semibold text-foreground tc-tabular">
          {expired ? "0%" : `${Math.round(ratio * 100)}%`}
        </span>
      </div>
      <div className="space-y-0.5">
        {label && <p className="text-[11px] text-muted-foreground">{label}</p>}
        <Countdown expiresAt={expiresAt} warningMinutes={warningMinutes} />
      </div>
    </div>
  );
}
