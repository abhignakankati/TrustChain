import { useState } from "react";
import { Check, Copy, Hash } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { shortenHex } from "./AddressChip";

export function HashChip({
  hash,
  label,
  className,
}: {
  hash: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopied(true);
      toast.success("Hash copied to clipboard");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy hash");
    }
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-xs text-foreground",
        className
      )}
    >
      <Hash className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
      {label && <span className="font-sans text-muted-foreground">{label}</span>}
      <code className="font-mono text-xs tc-tabular" title={hash}>
        {shortenHex(hash, 8, 6)}
      </code>
      <button
        type="button"
        onClick={handleCopy}
        className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Copy hash ${hash}`}
      >
        {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
      </button>
    </span>
  );
}
