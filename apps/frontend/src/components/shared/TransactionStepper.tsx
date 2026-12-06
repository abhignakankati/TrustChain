import { AlertCircle, CheckCircle2, Circle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HashChip } from "./HashChip";
import { cn } from "@/lib/utils";

export type TxStepStage = "idle" | "preparing" | "wallet" | "confirming" | "done" | "error";

const STAGES: ReadonlyArray<{ key: Exclude<TxStepStage, "idle" | "error">; label: string; detail: string }> = [
  { key: "preparing", label: "Preparing", detail: "Validating inputs and off-chain metadata" },
  { key: "wallet", label: "Confirm in wallet", detail: "Approve the transaction in MetaMask" },
  { key: "confirming", label: "Confirming on-chain", detail: "Waiting for block inclusion" },
  { key: "done", label: "Done", detail: "Recorded immutably on the blockchain" },
];

const ORDER: Record<Exclude<TxStepStage, "idle" | "error">, number> = {
  preparing: 0,
  wallet: 1,
  confirming: 2,
  done: 3,
};

export function TransactionStepper({
  stage,
  failedAtStage,
  txHash,
  error,
  onRetry,
  className,
}: {
  stage: TxStepStage;
  failedAtStage?: Exclude<TxStepStage, "idle" | "error">;
  txHash?: string | null;
  error?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  if (stage === "idle") return null;

  const activeIdx =
    stage === "error"
      ? failedAtStage
        ? ORDER[failedAtStage]
        : 1
      : ORDER[stage];

  return (
    <div
      className={cn("rounded-xl border border-border bg-secondary/40 p-4 space-y-3", className)}
      aria-live="polite"
    >
      <ol className="space-y-2.5">
        {STAGES.map((s, idx) => {
          const isDone = stage === "done" || idx < activeIdx;
          const isCurrent = stage !== "done" && stage !== "error" && idx === activeIdx;
          const isFailed = stage === "error" && idx === activeIdx;

          return (
            <li key={s.key} className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                {isDone ? (
                  <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
                ) : isFailed ? (
                  <AlertCircle className="size-4 text-danger" aria-hidden="true" />
                ) : isCurrent ? (
                  <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
                ) : (
                  <Circle className="size-4 text-muted-foreground/40" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-xs font-medium",
                    isDone
                      ? "text-success-foreground"
                      : isFailed
                        ? "text-danger-foreground"
                        : isCurrent
                          ? "text-foreground"
                          : "text-muted-foreground"
                  )}
                >
                  {s.label}
                </p>
                <p className="text-[11px] text-muted-foreground">{s.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>

      {txHash && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
          <span className="text-xs text-muted-foreground">Transaction hash</span>
          <HashChip hash={txHash} />
        </div>
      )}

      {stage === "error" && error && (
        <div role="alert" className="tc-alert-error flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>{error}</span>
          {onRetry && (
            <Button size="xs" variant="outline" onClick={onRetry} className="bg-card text-foreground">
              <RefreshCw className="size-3" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
