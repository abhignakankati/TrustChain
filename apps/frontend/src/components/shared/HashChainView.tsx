import { ArrowRight, Link2, ShieldCheck, ShieldAlert } from "lucide-react";
import type { IntegrityBatch } from "@/api/schemas";
import { StatusPill } from "./StatusPill";
import { HashChip } from "./HashChip";
import { cn } from "@/lib/utils";

export function HashChainView({
  batches,
  checkingId,
  className,
}: {
  batches: IntegrityBatch[];
  checkingId?: string | null;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:overflow-x-auto lg:pb-2">
        {batches.map((batch, idx) => {
          const isChecking = checkingId === batch.batchId;
          const isTampered = batch.status === "Tampered";

          return (
            <div key={batch.batchId} className="flex flex-col items-stretch lg:flex-row lg:items-center">
              <div
                className={cn(
                  "min-w-[260px] flex-1 rounded-xl border bg-card p-4 shadow-xs transition-colors space-y-2.5",
                  isTampered
                    ? "border-danger-border bg-danger-bg/40"
                    : isChecking
                      ? "border-primary ring-2 ring-ring/30"
                      : "border-border"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-foreground">{batch.batchId}</span>
                  <StatusPill status={batch.status} />
                </div>

                <div className="text-xs text-muted-foreground tc-tabular">
                  Blocks {batch.fromBlock}–{batch.toBlock} · {batch.eventCount} events
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">Prev</span>
                    <HashChip hash={batch.prevBatchHash} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">Hash</span>
                    <HashChip hash={batch.batchHash} />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-border/70 pt-2 text-[11px]">
                  {batch.anchoredOnChain ? (
                    <span className="inline-flex items-center gap-1 font-medium text-success-foreground">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      Anchored on-chain
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Link2 className="size-3.5" aria-hidden="true" />
                      Pending anchor
                    </span>
                  )}
                  <span className="text-muted-foreground tc-tabular">
                    {new Date(batch.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>

                {isTampered && batch.tamperDetail && (
                  <div role="alert" className="flex items-start gap-1.5 rounded-lg bg-danger-bg p-2 text-[11px] text-danger-foreground">
                    <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>{batch.tamperDetail}</span>
                  </div>
                )}
              </div>

              {idx < batches.length - 1 && (
                <div className="flex items-center justify-center py-1 lg:px-2 lg:py-0" aria-hidden="true">
                  <ArrowRight className="size-4 rotate-90 text-muted-foreground lg:rotate-0" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
