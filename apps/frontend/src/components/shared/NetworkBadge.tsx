import { AlertTriangle, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EXPECTED_CHAIN_ID } from "@/lib/contracts";
import { cn } from "@/lib/utils";

export function NetworkBadge({
  chainId,
  isWrongNetwork,
  onSwitchNetwork,
  className,
}: {
  chainId: number | null;
  isWrongNetwork: boolean;
  onSwitchNetwork?: () => void;
  className?: string;
}) {
  if (chainId === null) return null;

  if (isWrongNetwork) {
    return (
      <div className={cn("inline-flex items-center gap-1.5", className)}>
        <span
          title={`Wrong network: Chain ${chainId}. Expected Chain ${EXPECTED_CHAIN_ID}.`}
          className="inline-flex items-center gap-1.5 rounded-full border border-danger-border bg-danger-bg px-2.5 py-1 text-xs font-medium text-danger-foreground"
        >
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="tc-tabular">Wrong chain ({chainId})</span>
        </span>
        {onSwitchNetwork && (
          <Button size="xs" variant="outline" onClick={onSwitchNetwork}>
            Switch to {EXPECTED_CHAIN_ID}
          </Button>
        )}
      </div>
    );
  }

  return (
    <span
      title={`Connected EVM Chain ID: ${chainId}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground tc-tabular",
        className
      )}
    >
      <Wifi className="size-3 text-primary" aria-hidden="true" />
      <span>{chainId === 31337 ? "Hardhat 31337" : `Chain ${chainId}`}</span>
    </span>
  );
}
