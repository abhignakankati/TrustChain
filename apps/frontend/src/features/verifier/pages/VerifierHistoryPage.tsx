import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { CheckCircle2, Eye, History, XCircle } from "lucide-react";
import { IS_DEMO_MODE } from "@/api/client";
import type { VerificationEvent } from "@/api/schemas";
import { errMsg } from "@/hooks/useIdentity";
import { useVerificationHistoryQuery } from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { HashChip } from "@/components/shared/HashChip";
import { DataTable } from "@/components/shared/DataTable";
import { ErrorState } from "@/components/shared/ErrorState";
import { TableSkeleton } from "@/components/shared/SkeletonSet";
import { cn } from "@/lib/utils";

type OutcomeFilter = "All" | "Valid" | "Rejected";

export function VerifierHistoryPage() {
  const [filter, setFilter] = useState<OutcomeFilter>("All");
  const historyQuery = useVerificationHistoryQuery(true);

  const events = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const validCount = useMemo(() => events.filter((e) => e.valid).length, [events]);
  const invalidCount = useMemo(() => events.filter((e) => !e.valid).length, [events]);

  const filtered = useMemo(() => {
    if (filter === "Valid") return events.filter((e) => e.valid);
    if (filter === "Rejected") return events.filter((e) => !e.valid);
    return events;
  }, [events, filter]);

  const columns: LegacyColumnDef<VerificationEvent, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "checkedAt",
        header: "Checked At",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tc-tabular">
            {formatDateTime(row.original.checkedAt)}
          </span>
        ),
      },
      {
        accessorKey: "credentialType",
        header: "Credential",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="font-medium text-foreground">{row.original.credentialType ?? "Credential Check"}</p>
            <HashChip hash={row.original.credentialId} />
          </div>
        ),
      },
      {
        accessorKey: "valid",
        header: "Outcome",
        cell: ({ row }) => <StatusPill status={row.original.valid ? "Verified" : "Denied"} />,
      },
      {
        accessorKey: "error",
        header: "Detail",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.valid ? "Active on-chain and not revoked" : row.original.error ?? "Rejected"}
          </span>
        ),
      },
    ],
    []
  );

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Verification History"
        description="Audit trail of credential link checks executed against on-chain CredentialContract state."
        breadcrumbs={[
          { label: "Verifier Desk", to: "/verifier" },
          { label: "Verification History" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <Link to="/verifier" className={cn(buttonVariants({ size: "sm" }))}>
            <Eye className="size-4" aria-hidden="true" />
            Verify New Link
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Checks" value={events.length} icon={<History className="size-4" />} isDemo={IS_DEMO_MODE} />
        <StatCard label="Valid Passes" value={validCount} icon={<CheckCircle2 className="size-4" />} isDemo={IS_DEMO_MODE} />
        <StatCard label="Rejected / Revoked" value={invalidCount} icon={<XCircle className="size-4" />} isDemo={IS_DEMO_MODE} />
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter verification history">
        {(["All", "Valid", "Rejected"] as const).map((item) => (
          <Button
            key={item}
            size="xs"
            variant={filter === item ? "default" : "outline"}
            onClick={() => setFilter(item)}
          >
            {item}
          </Button>
        ))}
      </div>

      {historyQuery.isLoading ? (
        <TableSkeleton rows={5} />
      ) : historyQuery.error ? (
        <ErrorState message={errMsg(historyQuery.error)} onRetry={() => historyQuery.refetch()} />
      ) : (
        <DataTable
          data={filtered}
          columns={columns}
          searchPlaceholder="Filter by credential type, ID, or detail…"
          exportFilename="trustchain-verification-history"
          emptyTitle="No verification events recorded"
          emptyDescription="Verify a credential link from the Verifier Desk to log your first check."
          renderMobileCard={(ev) => (
            <div className="space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-foreground">{ev.credentialType ?? "Credential Check"}</p>
                <StatusPill status={ev.valid ? "Verified" : "Denied"} />
              </div>
              <HashChip hash={ev.credentialId} />
              <p className="text-muted-foreground">
                {ev.valid ? "Active on-chain" : ev.error ?? "Rejected"} · {formatDateTime(ev.checkedAt)}
              </p>
            </div>
          )}
        />
      )}
    </div>
  );
}
