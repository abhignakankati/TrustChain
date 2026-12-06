import { CheckCircle2, Clock, Shield, ShieldAlert, UserCheck } from "lucide-react";
import type { SensitivityLevel } from "@/api/schemas";
import { shortenHex } from "./AddressChip";
import { cn } from "@/lib/utils";

const TIERS: ReadonlyArray<{
  level: SensitivityLevel;
  label: string;
  rule: string;
}> = [
  { level: "Normal", label: "Normal", rule: "Auto-grant on policy match" },
  { level: "Sensitive", label: "Sensitive", rule: "1 designated approver" },
  { level: "Critical", label: "Critical", rule: "2 distinct approvers" },
];

export function AccessTierLadder({
  level,
  approver1,
  approver2,
  approvedBy1 = false,
  approvedBy2 = false,
  compact = false,
  className,
}: {
  level: SensitivityLevel;
  approver1?: string;
  approver2?: string;
  approvedBy1?: boolean;
  approvedBy2?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const activeIdx = TIERS.findIndex((t) => t.level === level);
  const requiredCount = level === "Critical" ? 2 : level === "Sensitive" ? 1 : 0;
  const approvedCount = (approvedBy1 ? 1 : 0) + (approvedBy2 ? 1 : 0);

  return (
    <div className={cn("space-y-2.5", className)}>
      <ol className="grid grid-cols-3 gap-1.5" aria-label={`Access tier ladder: ${level}`}>
        {TIERS.map((tier, idx) => {
          const reached = idx <= activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <li
              key={tier.level}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                isCurrent
                  ? tier.level === "Critical"
                    ? "border-danger-border bg-danger-bg/60 text-danger-foreground"
                    : tier.level === "Sensitive"
                      ? "border-warning-border bg-warning-bg/60 text-warning-foreground"
                      : "border-primary bg-accent-bg text-accent-foreground"
                  : reached
                    ? "border-border bg-secondary/70 text-foreground"
                    : "border-border/60 bg-background text-muted-foreground"
              )}
            >
              <div className="flex items-center gap-1">
                {tier.level === "Critical" ? (
                  <ShieldAlert className="size-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Shield className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span className="text-[11px] font-semibold">{tier.label}</span>
              </div>
              {!compact && <p className="mt-0.5 text-[10px] leading-tight opacity-85">{tier.rule}</p>}
            </li>
          );
        })}
      </ol>

      {requiredCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/50 px-2 py-0.5 text-[11px] font-medium text-foreground tc-tabular">
            <UserCheck className="size-3 text-primary" aria-hidden="true" />
            Approved {approvedCount} of {requiredCount}
          </span>

          {approver1 && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px]",
                approvedBy1
                  ? "border-success-border bg-success-bg text-success-foreground"
                  : "border-border bg-card text-muted-foreground"
              )}
              title={`Approver 1: ${approver1}`}
            >
              {approvedBy1 ? <CheckCircle2 className="size-3" /> : <Clock className="size-3" />}
              A1 {shortenHex(approver1)}
            </span>
          )}

          {level === "Critical" && approver2 && (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px]",
                approvedBy2
                  ? "border-success-border bg-success-bg text-success-foreground"
                  : "border-border bg-card text-muted-foreground"
              )}
              title={`Approver 2: ${approver2}`}
            >
              {approvedBy2 ? <CheckCircle2 className="size-3" /> : <Clock className="size-3" />}
              A2 {shortenHex(approver2)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
