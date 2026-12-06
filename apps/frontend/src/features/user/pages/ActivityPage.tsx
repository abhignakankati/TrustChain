import { useMemo, useState } from "react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { Activity, ShieldCheck } from "lucide-react";
import { IS_DEMO_MODE } from "@/api/client";
import type { AuditLogEntry } from "@/api/schemas";
import { errMsg } from "@/hooks/useIdentity";
import { useMyActivityQuery } from "@/hooks/useQueries";
import { formatDateTime, formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { HashChip } from "@/components/shared/HashChip";
import { AddressChip } from "@/components/shared/AddressChip";
import { StatusPill } from "@/components/shared/StatusPill";
import { ErrorState } from "@/components/shared/ErrorState";
import { TableSkeleton } from "@/components/shared/SkeletonSet";

export function ActivityPage() {
  const [contractFilter, setContractFilter] = useState<string>("All");
  const activityQuery = useMyActivityQuery({ limit: 100, skip: 0 }, true);

  const logs = useMemo(() => activityQuery.data?.logs ?? [], [activityQuery.data?.logs]);

  const contractOptions = useMemo(() => {
    const names = Array.from(new Set(logs.map((entry) => entry.contractName)));
    return ["All", ...(names.length > 0 ? names : ["IdentityContract", "CredentialContract", "AccessControlContract"])];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (contractFilter === "All") return logs;
    return logs.filter((entry) => entry.contractName === contractFilter);
  }, [logs, contractFilter]);

  const latestBlock = useMemo(
    () => logs.reduce((max, entry) => Math.max(max, entry.blockNumber), 0),
    [logs]
  );

  const columns: LegacyColumnDef<AuditLogEntry, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "timestamp",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tc-tabular">
            {formatDateTime(row.original.timestamp)}
          </span>
        ),
      },
      {
        accessorKey: "contractName",
        header: "Contract",
        cell: ({ row }) => (
          <span className="inline-flex items-center rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs font-medium text-foreground">
            {row.original.contractName}
          </span>
        ),
      },
      {
        accessorKey: "eventName",
        header: "Event",
        cell: ({ row }) => <span className="font-mono text-xs font-semibold text-foreground">{row.original.eventName}</span>,
      },
      {
        accessorKey: "actor",
        header: "Actor",
        cell: ({ row }) =>
          row.original.actor ? (
            <AddressChip address={row.original.actor} />
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "blockNumber",
        header: "Block",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground tc-tabular">
            #{formatNumber(row.original.blockNumber)}
          </span>
        ),
      },
      {
        accessorKey: "transactionHash",
        header: "Transaction",
        cell: ({ row }) => <HashChip hash={row.original.transactionHash} />,
      },
    ],
    []
  );

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="My Activity"
        description="Chronological record of your wallet's on-chain identity, credential, and access control events."
        breadcrumbs={[
          { label: "Member Workspace", to: "/dashboard" },
          { label: "My Activity" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={<StatusPill status="Verified" label="Anchored on-chain" />}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="tc-card space-y-1">
          <p className="tc-label">Recorded Events</p>
          <p className="text-2xl font-semibold text-foreground tc-tabular">{formatNumber(logs.length)}</p>
        </div>
        <div className="tc-card space-y-1">
          <p className="tc-label">Filtered View</p>
          <p className="text-2xl font-semibold text-foreground tc-tabular">{formatNumber(filteredLogs.length)}</p>
        </div>
        <div className="tc-card space-y-1">
          <p className="tc-label">Latest Block Indexed</p>
          <p className="font-mono text-2xl font-semibold text-foreground tc-tabular">
            {latestBlock > 0 ? `#${formatNumber(latestBlock)}` : "—"}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter activity by smart contract">
        {contractOptions.map((name) => (
          <Button
            key={name}
            size="xs"
            variant={contractFilter === name ? "default" : "outline"}
            onClick={() => setContractFilter(name)}
          >
            {name}
          </Button>
        ))}
      </div>

      {activityQuery.isLoading ? (
        <TableSkeleton rows={6} />
      ) : activityQuery.error ? (
        <ErrorState
          title="Could not load activity log"
          message={errMsg(activityQuery.error)}
          onRetry={() => activityQuery.refetch()}
        />
      ) : (
        <DataTable
          data={filteredLogs}
          columns={columns}
          searchPlaceholder="Filter by event name, contract, or tx hash…"
          exportFilename="my-trustchain-activity"
          emptyTitle="No activity events recorded yet"
          emptyDescription="Once you sign transactions for registration, credentials, or access requests, they will appear here."
          renderMobileCard={(entry) => (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground">
                  <Activity className="size-3.5 text-primary" aria-hidden="true" />
                  {entry.eventName}
                </span>
                <span className="rounded border border-border bg-secondary/60 px-2 py-0.5 text-[11px]">
                  {entry.contractName}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                <span className="tc-tabular">{formatDateTime(entry.timestamp)}</span>
                <span className="font-mono tc-tabular">Block #{formatNumber(entry.blockNumber)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <HashChip hash={entry.transactionHash} />
                <span className="inline-flex items-center gap-1 text-[11px] text-success-foreground">
                  <ShieldCheck className="size-3" aria-hidden="true" />
                  On-chain
                </span>
              </div>
            </div>
          )}
        />
      )}
    </div>
  );
}
