import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";

export function DemoBadge({ className, label = "Demo data" }: { className?: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-info-border bg-info-bg px-2 py-0.5 text-[11px] font-medium text-info-foreground",
        className
      )}
      title="Rendered using seeded demonstration data (VITE_USE_MOCKS)"
    >
      <FlaskConical className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
