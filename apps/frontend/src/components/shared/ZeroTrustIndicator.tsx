import { useEffect, useState } from "react";
import { CheckCircle2, ShieldAlert, Activity } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useZeroTrustChecks } from "@/hooks/useZeroTrustChecks";
import { shortenHex } from "./AddressChip";
import { StatusPill } from "./StatusPill";
import { cn } from "@/lib/utils";

export function ZeroTrustIndicator({ isAuthenticated }: { isAuthenticated: boolean }) {
  const checks = useZeroTrustChecks();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!isAuthenticated) return null;

  const latest = checks[0];
  const secondsAgo = latest ? Math.max(0, Math.floor((now - latest.timestamp) / 1000)) : null;
  const healthy = latest ? latest.passed : true;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="xs"
            className="gap-1.5 rounded-full border-border bg-card px-2.5 text-xs font-medium"
            title="Zero Trust live verification status"
          />
        }
      >
        <span className="relative flex size-2">
          <span
            className={cn(
              "absolute inline-flex h-full w-full rounded-full opacity-75 motion-reduce:hidden",
              healthy ? "animate-ping bg-success" : "bg-danger"
            )}
          />
          <span className={cn("relative inline-flex size-2 rounded-full", healthy ? "bg-success" : "bg-danger")} />
        </span>
        <span className="sr-only">Zero Trust status: </span>
        <span className="hidden sm:inline tc-tabular">
          {secondsAgo === null ? "Zero Trust active" : `On-chain verified ${secondsAgo}s ago`}
        </span>
      </PopoverTrigger>

      <PopoverContent align="end" aria-label="Zero Trust Live Checks" className="w-80 rounded-2xl p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Activity className="size-4 text-primary" aria-hidden="true" />
              <p className="text-sm font-semibold text-foreground">Zero Trust Live Checks</p>
            </div>
            <span className="text-[11px] text-muted-foreground tc-tabular">{checks.length} recent</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Every session and privileged action is continuously verified against IdentityContract.
          </p>

          {checks.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
              Waiting for first on-chain check…
            </p>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {checks.slice(0, 6).map((chk) => (
                <li
                  key={chk.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-border bg-secondary/40 p-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      {chk.passed ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                      ) : (
                        <ShieldAlert className="size-3.5 shrink-0 text-danger" />
                      )}
                      <span className="font-mono text-[11px] text-foreground">{shortenHex(chk.address)}</span>
                    </div>
                    <p className="truncate text-[11px] text-muted-foreground">{chk.detail}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <StatusPill status={chk.status === "Error" ? "Denied" : chk.status} className="px-2 py-0 text-[10px]" />
                    <span className="text-[10px] text-muted-foreground tc-tabular">
                      {chk.latencyMs}ms · {chk.source}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
