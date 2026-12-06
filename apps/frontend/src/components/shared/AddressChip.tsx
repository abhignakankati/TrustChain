import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function shortenHex(value: string, start = 6, end = 4): string {
  if (value.length <= start + end + 2) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

export function AddressChip({
  address,
  label,
  explorerUrl,
  className,
}: {
  address: string;
  label?: string;
  explorerUrl?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      toast.success("Address copied to clipboard");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy address");
    }
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/70 px-2 py-0.5 text-xs text-foreground",
        className
      )}
    >
      {label && <span className="font-sans text-muted-foreground">{label}</span>}
      <code className="font-mono text-xs tc-tabular" title={address}>
        {shortenHex(address)}
      </code>
      <button
        type="button"
        onClick={handleCopy}
        className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Copy address ${address}`}
      >
        {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
      </button>
      {explorerUrl && (
        <a
          href={explorerUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`View ${address} on explorer`}
        >
          <ExternalLink className="size-3" />
        </a>
      )}
    </span>
  );
}
