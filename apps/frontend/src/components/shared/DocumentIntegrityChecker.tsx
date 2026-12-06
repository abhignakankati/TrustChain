import { useState } from "react";
import { CheckCircle2, Lock, ShieldAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FileDropzone } from "./FileDropzone";
import { HashChip } from "./HashChip";
import { cn } from "@/lib/utils";

function normalizeHexHash(input: string): string {
  const clean = input.trim().toLowerCase();
  if (!clean) return "";
  return clean.startsWith("0x") ? clean : `0x${clean}`;
}

async function computeFileSha256(file: File, onProgress: (pct: number) => void): Promise<string> {
  onProgress(20);
  const buffer = await file.arrayBuffer();
  onProgress(65);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    onProgress(100);
    const bytes = Array.from(new Uint8Array(digest));
    return "0x" + bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("Web Crypto SHA-256 requires a secure browser context (localhost or HTTPS).");
}

function HashDiffLine({
  label,
  value,
  compareTo,
}: {
  label: string;
  value: string;
  compareTo?: string;
}) {
  const normSelf = normalizeHexHash(value);
  const normOther = compareTo ? normalizeHexHash(compareTo) : "";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <HashChip hash={normSelf} />
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-secondary/40 px-3 py-2 font-mono text-xs tracking-tight break-all">
        {normSelf.split("").map((ch, idx) => {
          const mismatch = Boolean(normOther && idx < normOther.length && normOther[idx] !== ch);
          return (
            <span
              key={idx}
              className={cn(
                mismatch ? "rounded-[2px] bg-danger-bg px-[1px] font-bold text-danger-foreground underline" : "text-foreground"
              )}
            >
              {ch}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function DocumentIntegrityChecker({
  expectedHash: fixedExpectedHash,
  readOnlyExpected = false,
  className,
}: {
  expectedHash?: string;
  readOnlyExpected?: boolean;
  className?: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [computedHash, setComputedHash] = useState<string | null>(null);
  const [expectedInput, setExpectedInput] = useState<string>(fixedExpectedHash ?? "");
  const [hashError, setHashError] = useState<string | null>(null);

  const effectiveExpected = fixedExpectedHash ?? expectedInput;
  const normComputed = computedHash ? normalizeHexHash(computedHash) : "";
  const normExpected = effectiveExpected ? normalizeHexHash(effectiveExpected) : "";
  const hasComparison = Boolean(normComputed && normExpected);
  const isGenuine = hasComparison && normComputed === normExpected;

  const handleSelect = async (selected: File | null) => {
    setFile(selected);
    setComputedHash(null);
    setHashError(null);
    if (!selected) {
      setProgress(null);
      return;
    }

    try {
      setProgress(10);
      const hash = await computeFileSha256(selected, setProgress);
      setComputedHash(hash);
    } catch (err) {
      setProgress(null);
      setHashError(err instanceof Error ? err.message : "Failed to hash file locally.");
    }
  };

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-start gap-2.5 rounded-xl border border-accent-border bg-accent-bg/60 px-3.5 py-2.5 text-xs text-accent-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          <strong>Client-side privacy:</strong> Your file is hashed locally in your browser via Web Crypto SHA-256 and
          never leaves your device.
        </span>
      </div>

      {!readOnlyExpected && (
        <label className="tc-label">
          Expected on-chain SHA-256 hash
          <Input
            value={expectedInput}
            onChange={(e) => setExpectedInput(e.target.value)}
            placeholder="0x3f79bb7b435b0532..."
            className="mt-1.5 font-mono text-xs"
            spellCheck={false}
          />
        </label>
      )}

      <FileDropzone
        file={file}
        onFileSelect={handleSelect}
        progress={progress}
        accept=".pdf,image/png,image/jpeg,image/webp,*/*"
        helperText="Drop any credential PDF or image to compute its SHA-256 fingerprint locally"
      />

      {hashError && (
        <div role="alert" className="tc-alert-error text-xs">
          {hashError}
        </div>
      )}

      {computedHash && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-4">
          {hasComparison && (
            <div
              role="status"
              className={cn(
                "flex items-center gap-3 rounded-xl border p-4",
                isGenuine
                  ? "border-success-border bg-success-bg text-success-foreground"
                  : "border-danger-border bg-danger-bg text-danger-foreground"
              )}
            >
              {isGenuine ? (
                <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="size-6 shrink-0" aria-hidden="true" />
              )}
              <div>
                <p className="text-base font-semibold">{isGenuine ? "Genuine document" : "Tampered or mismatched file"}</p>
                <p className="text-xs opacity-90">
                  {isGenuine
                    ? "The local SHA-256 digest matches the on-chain credential hash byte-for-byte."
                    : "The computed SHA-256 digest differs from the expected hash (differing characters highlighted below)."}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <HashDiffLine label="Computed (Local Browser)" value={normComputed} compareTo={normExpected || undefined} />
            {normExpected && (
              <HashDiffLine label="Expected (On-chain Record)" value={normExpected} compareTo={normComputed} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
