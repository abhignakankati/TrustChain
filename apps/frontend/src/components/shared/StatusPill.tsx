import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
  CircleDashed,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "success" | "warning" | "danger" | "info" | "neutral";

interface StatusConfig {
  tone: Tone;
  icon: typeof CheckCircle2;
  label?: string;
}

const STATUS_MAP: Record<string, StatusConfig> = {
  Active: { tone: "success", icon: CheckCircle2 },
  Granted: { tone: "success", icon: CheckCircle2 },
  Verified: { tone: "success", icon: ShieldCheck },
  Low: { tone: "success", icon: ShieldCheck, label: "Low risk" },
  Normal: { tone: "info", icon: ShieldCheck },

  Pending: { tone: "warning", icon: Clock },
  Expiring: { tone: "warning", icon: AlertTriangle },
  Sensitive: { tone: "warning", icon: AlertTriangle },
  Medium: { tone: "warning", icon: AlertTriangle, label: "Medium risk" },
  Suspended: { tone: "warning", icon: PauseCircle },
  Unchecked: { tone: "neutral", icon: CircleDashed },

  Revoked: { tone: "danger", icon: Ban },
  Expired: { tone: "danger", icon: Clock },
  Denied: { tone: "danger", icon: XCircle },
  Tampered: { tone: "danger", icon: ShieldAlert },
  Critical: { tone: "danger", icon: ShieldAlert },
  High: { tone: "danger", icon: ShieldAlert, label: "High risk" },

  None: { tone: "neutral", icon: CircleDashed, label: "Unregistered" },
};

const TONE_CLASSES: Record<Tone, string> = {
  success: "border-success-border bg-success-bg text-success-foreground",
  warning: "border-warning-border bg-warning-bg text-warning-foreground",
  danger: "border-danger-border bg-danger-bg text-danger-foreground",
  info: "border-info-border bg-info-bg text-info-foreground",
  neutral: "border-neutral-border bg-neutral-bg text-neutral-foreground",
};

export function StatusPill({
  status,
  label,
  className,
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const cfg = STATUS_MAP[status] ?? { tone: "neutral" as const, icon: CircleDashed };
  const Icon = cfg.icon;
  const text = label ?? cfg.label ?? status;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[cfg.tone],
        className
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
