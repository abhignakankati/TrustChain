import { useId, useRef, useState, type DragEvent } from "react";
import { FileCheck2, UploadCloud, X } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FileDropzone({
  file,
  onFileSelect,
  accept = ".pdf,image/png,image/jpeg,image/webp",
  maxSizeMb = 10,
  progress,
  disabled = false,
  helperText = "PDF, PNG, JPEG, or WebP up to 10 MB",
  privacyNote,
  className,
}: {
  file: File | null;
  onFileSelect: (file: File | null) => void;
  accept?: string;
  maxSizeMb?: number;
  progress?: number | null;
  disabled?: boolean;
  helperText?: string;
  privacyNote?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const validateAndSet = (candidate: File | null) => {
    setLocalError(null);
    if (!candidate) {
      onFileSelect(null);
      return;
    }
    if (candidate.size > maxSizeMb * 1024 * 1024) {
      setLocalError(`File exceeds ${maxSizeMb} MB limit.`);
      return;
    }
    onFileSelect(candidate);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0] ?? null;
    validateAndSet(dropped);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={accept}
        aria-label="Choose a file to upload"
        tabIndex={-1}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => validateAndSet(e.target.files?.[0] ?? null)}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "flex items-center justify-between gap-3 rounded-xl border-2 border-dashed p-5 transition-colors",
          dragging
            ? "border-primary bg-accent-bg/70"
            : "border-border bg-secondary/30 hover:border-primary/60 hover:bg-secondary/50",
          disabled && "pointer-events-none opacity-60"
        )}
      >
        {file ? (
          <>
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-bg text-primary">
                <FileCheck2 className="size-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
                <p className="text-xs text-muted-foreground tc-tabular">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
            </button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label="Remove selected file"
              onClick={() => {
                if (inputRef.current) inputRef.current.value = "";
                validateAndSet(null);
              }}
            >
              <X className="size-4" />
            </Button>
          </>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center py-2 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
          >
            <UploadCloud className="size-7 text-muted-foreground" aria-hidden="true" />
            <span className="mt-2 text-sm font-medium text-foreground">
              Drop a file here or <span className="text-primary underline underline-offset-2">browse</span>
            </span>
            <span className="mt-1 text-xs text-muted-foreground">{helperText}</span>
          </button>
        )}
      </div>

      {typeof progress === "number" && progress >= 0 && (
        <div className="space-y-1">
          <Progress value={progress} aria-label="File processing progress" />
          <p className="text-right text-[11px] text-muted-foreground tc-tabular">{Math.round(progress)}%</p>
        </div>
      )}

      {privacyNote && <p className="text-xs text-muted-foreground">{privacyNote}</p>}
      {localError && (
        <p role="alert" className="text-xs text-danger-foreground">
          {localError}
        </p>
      )}
    </div>
  );
}
