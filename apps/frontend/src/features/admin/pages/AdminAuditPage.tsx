import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { Activity, Anchor, CheckCircle2, FileCheck2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { anchorIntegrityBatch, runIntegrityCheck } from "@/api/audit";
import { IS_DEMO_MODE } from "@/api/client";
import type { AuditLogEntry } from "@/api/schemas";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, useAuditLogsQuery, useIntegrityBatchesQuery } from "@/hooks/useQueries";
import { formatDateTime, formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { StatusPill } from "@/components/shared/StatusPill";
import { HashChip } from "@/components/shared/HashChip";
import { AddressChip } from "@/components/shared/AddressChip";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton, TableSkeleton } from "@/components/shared/SkeletonSet";

export function AdminAuditPage() {
  const qc = useQueryClient();
  const [contractFilter, setContractFilter] = useState<string>("All");

  const logsQuery = useAuditLogsQuery({ limit: 100, skip: 0 }, true);
  const integrityQuery = useIntegrityBatchesQuery(true);

  const logs = useMemo(() => logsQuery.data?.logs ?? [], [logsQuery.data?.logs]);
  const batches = useMemo(() => integrityQuery.data ?? [], [integrityQuery.data]);

  const contractOptions = useMemo(() => {
    const names = Array.from(new Set(logs.map((entry) => entry.contractName)));
    return ["All", ...(names.length > 0 ? names : ["IdentityContract", "CredentialContract", "AccessControlContract"])];
  }, [logs]);

  const filteredLogs = useMemo(() => {
    if (contractFilter === "All") return logs;
    return logs.filter((entry) => entry.contractName === contractFilter);
  }, [logs, contractFilter]);

  const verifyChain = useMutation({
    mutationFn: runIntegrityCheck,
    onSuccess: (nextBatches) => {
      const tampered = nextBatches.filter((b) => b.status === "Tampered").length;
      if (tampered > 0) {
        toast.error(`${tampered} batch(es) failed Merkle integrity verification!`);
      } else {
        toast.success(`Verified ${nextBatches.length} chained Merkle audit batches`);
      }
      qc.invalidateQueries({ queryKey: queryKeys.integrityBatches });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const anchorBatch = useMutation({
    mutationFn: anchorIntegrityBatch,
    onSuccess: (batch) => {
      toast.success(`Anchored ${batch.batchId} root on-chain`);
      qc.invalidateQueries({ queryKey: queryKeys.integrityBatches });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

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
          <span className="rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs font-medium text-foreground">
            {row.original.contractName}
          </span>
        ),
      },
      {
        accessorKey: "eventName",
        header: "Event",
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-foreground">{row.original.eventName}</span>
        ),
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
        title="Audit & Merkle Integrity"
        description="Inspect cross-contract immutable audit events and verify chained SHA-256 Merkle audit batches."
        breadcrumbs={[
          { label: "Admin Console", to: "/admin" },
          { label: "Audit & Integrity" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={verifyChain.isPending}
              onClick={() => verifyChain.mutate()}
            >
              <FileCheck2 className="size-4" aria-hidden="true" />
              {verifyChain.isPending ? "Verifying chain…" : "Verify Merkle Chain"}
            </Button>
            <Button size="sm" disabled={anchorBatch.isPending} onClick={() => anchorBatch.mutate()}>
              <Anchor className="size-4" aria-hidden="true" />
              {anchorBatch.isPending ? "Anchoring…" : "Anchor Latest Batch"}
            </Button>
          </div>
        }
      />

      {/* Merkle Batch Chain Strip */}
      <section className="tc-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="tc-section-title">Chained Audit Merkle Batches</h2>
            <p className="text-xs text-muted-foreground">
              Each batch links to the previous batch hash and anchors its Merkle root to guarantee tamper evidence.
            </p>
          </div>
        </div>

        {integrityQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : integrityQuery.error ? (
          <ErrorState message={errMsg(integrityQuery.error)} onRetry={() => integrityQuery.refetch()} />
        ) : batches.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="size-5" />}
            title="No integrity batches computed yet"
            description="Click 'Verify Merkle Chain' above to compute and validate the first audit batch."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {batches.map((b) => (
              <article
                key={b.batchId}
                className="rounded-xl border border-border bg-secondary/30 p-4 text-xs space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-foreground">{b.batchId}</span>
                  <StatusPill status={b.status} />
                </div>
                <p className="text-muted-foreground tc-tabular">
                  Blocks #{formatNumber(b.fromBlock)}–#{formatNumber(b.toBlock)} · {formatNumber(b.eventCount)} events
                </p>
                <div className="space-y-1.5">
                  <HashChip hash={b.merkleRoot} label="Root" />
                  <HashChip hash={b.prevBatchHash} label="Prev" />
                </div>
                <div className="flex items-center justify-between border-t border-border/70 pt-2 text-[11px]">
                  <span className={b.anchoredOnChain ? "text-success-foreground" : "text-muted-foreground"}>
                    {b.anchoredOnChain ? "Anchored on-chain" : "Pending anchor"}
                  </span>
                  {b.anchoredOnChain && <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Contract Filter + System Audit Table */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter audit logs by contract">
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

      {logsQuery.isLoading ? (
        <TableSkeleton rows={6} />
      ) : logsQuery.error ? (
        <ErrorState message={errMsg(logsQuery.error)} onRetry={() => logsQuery.refetch()} />
      ) : (
        <DataTable
          data={filteredLogs}
          columns={columns}
          searchPlaceholder="Filter system events by event, actor, or tx hash…"
          exportFilename="trustchain-system-audit"
          emptyTitle="No audit events found"
          emptyDescription="Indexed smart contract events across Identity, Credential, and Access Control appear here."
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
              <div className="flex items-center justify-between text-muted-foreground tc-tabular">
                <span>{formatDateTime(entry.timestamp)}</span>
                <span className="font-mono">#{formatNumber(entry.blockNumber)}</span>
              </div>
              <HashChip hash={entry.transactionHash} />
            </div>
          )}
        />
      )}
    </div>
  );
}
