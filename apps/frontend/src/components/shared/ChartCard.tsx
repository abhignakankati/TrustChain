import { useState, type ReactNode } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "./DemoBadge";
import { cn } from "@/lib/utils";

export function ChartCard({
  title,
  description,
  children,
  tableView,
  isDemo,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  tableView?: ReactNode;
  isDemo?: boolean;
  className?: string;
}) {
  const [showTable, setShowTable] = useState(false);

  return (
    <section className={cn("tc-card flex flex-col gap-4 p-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {isDemo && <DemoBadge />}
          </div>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>

        {tableView && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
          >
            {showTable ? (
              <>
                <BarChart3 className="size-3.5" aria-hidden="true" />
                Chart view
              </>
            ) : (
              <>
                <Table2 className="size-3.5" aria-hidden="true" />
                Data table
              </>
            )}
          </Button>
        )}
      </div>

      <div className="min-h-[200px] w-full">{showTable && tableView ? tableView : children}</div>
    </section>
  );
}
