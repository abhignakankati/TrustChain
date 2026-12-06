import { ArrowLeftRight, ArrowRight, Ban, CheckCircle2, Clock, CircleDashed, PauseCircle } from "lucide-react";
import type { IdentityStatus } from "@/api/schemas";
import { StatusPill } from "./StatusPill";
import { cn } from "@/lib/utils";

const STATES: Array<{
  status: IdentityStatus;
  title: string;
  description: string;
  icon: typeof CheckCircle2;
}> = [
  {
    status: "None",
    title: "Unregistered",
    description: "New wallet with no on-chain identity record yet.",
    icon: CircleDashed,
  },
  {
    status: "Pending",
    title: "Pending Approval",
    description: "Salted reference hash recorded on-chain; awaiting admin review.",
    icon: Clock,
  },
  {
    status: "Active",
    title: "Active",
    description: "Verified identity. Permitted to hold credentials and request Zero Trust access.",
    icon: CheckCircle2,
  },
  {
    status: "Suspended",
    title: "Suspended",
    description: "Temporarily paused by an admin; can be reactivated after review.",
    icon: PauseCircle,
  },
  {
    status: "Revoked",
    title: "Revoked (Irreversible)",
    description: "Permanently terminated on-chain. Cannot be reactivated.",
    icon: Ban,
  },
];

export function IdentityLifecycleDiagram({
  currentStatus,
  className,
}: {
  currentStatus: IdentityStatus;
  className?: string;
}) {
  const activeMeta = STATES.find((s) => s.status === currentStatus) ?? STATES[0];

  return (
    <section
      aria-label="Identity lifecycle diagram"
      className={cn("rounded-xl border border-border bg-card p-5 space-y-4 text-left", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">On-chain Identity Lifecycle</h2>
        <StatusPill status={currentStatus} />
      </div>

      <ol className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-stretch sm:gap-1.5" role="list">
        {STATES.map((item, idx) => {
          const Icon = item.icon;
          const isCurrent = item.status === currentStatus;
          const isSuspendedEdge = idx === 3;
          const isRevokedEdge = idx === 4;

          return (
            <li key={item.status} className="flex min-w-[116px] flex-1 flex-col sm:flex-row sm:items-center">
              <div
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex flex-1 flex-col justify-between gap-1.5 rounded-xl border p-3 transition-colors",
                  isCurrent
                    ? item.status === "Revoked" || item.status === "Suspended"
                      ? "border-danger-border bg-danger-bg/60 ring-2 ring-danger/25"
                      : item.status === "Pending"
                        ? "border-warning-border bg-warning-bg/70 ring-2 ring-warning/25"
                        : "border-primary bg-accent-bg ring-2 ring-ring/25"
                    : "border-border bg-secondary/40"
                )}
              >
                <div className="flex items-center gap-1.5">
                  <Icon
                    className={cn(
                      "size-3.5 shrink-0",
                      isCurrent ? "text-foreground" : "text-muted-foreground"
                    )}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-foreground">{item.status}</span>
                </div>
                <span className="text-[11px] leading-snug text-muted-foreground">{item.title}</span>
              </div>

              {idx < STATES.length - 1 && (
                <div className="flex items-center justify-center py-0.5 sm:px-1 sm:py-0" aria-hidden="true">
                  {isSuspendedEdge ? (
                    <ArrowLeftRight className="size-3.5 rotate-90 text-muted-foreground sm:rotate-0" />
                  ) : isRevokedEdge ? null : (
                    <ArrowRight className="size-3.5 rotate-90 text-muted-foreground sm:rotate-0" />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="rounded-lg border border-border/80 bg-secondary/40 px-3.5 py-2.5 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Current state ({activeMeta.status}):</span>{" "}
        {activeMeta.description}
      </div>
    </section>
  );
}
