import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function QRCodeCard({
  value,
  title = "Verification QR Code",
  subtitle,
  className,
}: {
  value: string;
  title?: string;
  subtitle?: string;
  className?: string;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: 220,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [value]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Verification link copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  return (
    <div className={cn("tc-card flex flex-col items-center gap-3 p-5 text-center", className)}>
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>

      <div className="rounded-xl border border-border bg-white p-2.5 shadow-xs">
        {dataUrl ? (
          <img src={dataUrl} alt={`QR code for ${value}`} className="size-44" />
        ) : (
          <div className="flex size-44 items-center justify-center text-xs text-muted-foreground">
            Generating QR…
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button size="sm" variant="outline" onClick={handleCopy}>
          {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        {dataUrl && (
          <a
            href={dataUrl}
            download="trustchain-verify-qr.png"
            className="inline-flex h-8 items-center gap-1 rounded-4xl border border-border bg-input/30 px-3 text-sm font-medium text-foreground transition-colors hover:bg-input/50"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Save PNG
          </a>
        )}
      </div>
    </div>
  );
}
