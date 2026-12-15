import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { Award, Ban, FileBadge2, Layers, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { attachCredentialClaims, checkRevokeIntent } from "@/api/credentials";
import { IS_DEMO_MODE } from "@/api/client";
import { syncChainIndex } from "@/api/users";
import type { CredentialClaim, CredentialRecord } from "@/api/schemas";
import { formatChainError, getCredentialContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, useIssuedCredentialsQuery } from "@/hooks/useQueries";
import { formatDate } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { DataTable } from "@/components/shared/DataTable";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton, TableSkeleton } from "@/components/shared/SkeletonSet";
import { getIssuerCredentialState, type IssuerCredentialState } from "../lib/credentialHelpers";
import { cn } from "@/lib/utils";

const MerkleTreeView = lazy(() =>
  import("@/components/shared/MerkleTreeView").then((m) => ({ default: m.MerkleTreeView }))
);

type RegistryFilter = "All" | IssuerCredentialState;

export function IssuedRegistryPage() {
  const qc = useQueryClient();
  const { isWrongNetwork } = useAuth();
  const issuedQuery = useIssuedCredentialsQuery(true);

  const [statusFilter, setStatusFilter] = useState<RegistryFilter>("All");
  const [revokeTarget, setRevokeTarget] = useState<CredentialRecord | null>(null);
  const [revokeStage, setRevokeStage] = useState<TxStepStage>("idle");
  const [revokeTxHash, setRevokeTxHash] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  const [claimsTarget, setClaimsTarget] = useState<CredentialRecord | null>(null);
  const [draftClaims, setDraftClaims] = useState<CredentialClaim[]>([]);

  const issuedList = useMemo(() => issuedQuery.data ?? [], [issuedQuery.data]);

  const counts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    let revoked = 0;
    for (const c of issuedList) {
      const s = getIssuerCredentialState(c);
      if (s === "Active") active++;
      else if (s === "Expiring") expiring++;
      else if (s === "Expired") expired++;
      else revoked++;
    }
    return { active, expiring, expired, revoked };
  }, [issuedList]);

  const chartData = useMemo(
    () => [
      { status: "Active", count: counts.active, color: "var(--success)" },
      { status: "Expiring", count: counts.expiring, color: "var(--warning)" },
      { status: "Expired", count: counts.expired, color: "var(--neutral)" },
      { status: "Revoked", count: counts.revoked, color: "var(--danger)" },
    ],
    [counts]
  );

  const filteredRows = useMemo(() => {
    if (statusFilter === "All") return issuedList;
    return issuedList.filter((c) => getIssuerCredentialState(c) === statusFilter);
  }, [issuedList, statusFilter]);

  const openClaimsDialog = (cred: CredentialRecord) => {
    setClaimsTarget(cred);
    setDraftClaims(
      cred.claims && cred.claims.length > 0
        ? cred.claims.map((c) => ({ ...c }))
        : [{ key: "fullName", label: "Full Name", value: "" }]
    );
  };

  const saveClaimsMutation = useMutation({
    mutationFn: async () => {
      if (!claimsTarget) throw new Error("No credential selected");
      const clean = draftClaims
        .map((c) => ({
          key: c.key.trim(),
          label: c.label.trim() || c.key.trim(),
          value: c.value.trim(),
        }))
        .filter((c) => c.key.length > 0 && c.value.length > 0);
      if (clean.length === 0) throw new Error("Add at least one claim with a key and value.");
      return attachCredentialClaims(claimsTarget.credentialId, clean);
    },
    onSuccess: (updated) => {
      setClaimsTarget(updated);
      toast.success("Structured claims anchored with updated Merkle root");
      qc.invalidateQueries({ queryKey: queryKeys.issuedCredentials });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeMutation = useMutation({
    mutationFn: async (cred: CredentialRecord) => {
      setRevokeError(null);
      setRevokeTxHash(null);
      setRevokeStage("preparing");

      const intent = await checkRevokeIntent(cred.credentialId);
      if (!intent.canRevoke) {
        throw new Error("Only the original issuer wallet may revoke this credential.");
      }

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setRevokeStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setRevokeStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setRevokeTxHash(`0xdemorevoke${cred.credentialId.slice(2, 10)}`);
        setRevokeStage("done");
        return cred;
      }

      setRevokeStage("wallet");
      const contract = await getCredentialContract(true);
      const tx = await contract.revokeCredential(cred.credentialId);
      setRevokeTxHash(tx.hash ?? null);
      setRevokeStage("confirming");
      await tx.wait();
      await syncChainIndex().catch(() => {});
      setRevokeStage("done");
      return cred;
    },
    onSuccess: (cred) => {
      setRevokeTarget(null);
      toast.success(`Revoked "${cred.credentialType}" on-chain`);
      qc.invalidateQueries({ queryKey: queryKeys.issuedCredentials });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setRevokeStage("error");
      setRevokeError(msg);
      toast.error(msg);
    },
  });

  const columns: LegacyColumnDef<CredentialRecord, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "credentialType",
        header: "Credential",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="font-medium text-foreground">{row.original.credentialType}</p>
            <HashChip hash={row.original.credentialId} />
          </div>
        ),
      },
      {
        accessorKey: "subject",
        header: "Subject",
        cell: ({ row }) => <AddressChip address={row.original.subject} />,
      },
      {
        accessorKey: "status",
        header: "State",
        cell: ({ row }) => <StatusPill status={getIssuerCredentialState(row.original)} />,
      },
      {
        accessorKey: "issuedAt",
        header: "Issued",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tc-tabular">
            {formatDate(row.original.issuedAt)}
          </span>
        ),
      },
      {
        accessorKey: "expiresAt",
        header: "Expires",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tc-tabular">
            {formatDate(row.original.expiresAt)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const state = getIssuerCredentialState(row.original);
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="xs" variant="outline" onClick={() => openClaimsDialog(row.original)}>
                <Layers className="size-3" aria-hidden="true" />
                Claims ({row.original.claims?.length ?? 0})
              </Button>
              {state !== "Revoked" && (
                <Button
                  size="xs"
                  variant="destructive"
                  disabled={isWrongNetwork}
                  onClick={() => {
                    setRevokeStage("idle");
                    setRevokeError(null);
                    setRevokeTarget(row.original);
                  }}
                >
                  <Ban className="size-3" aria-hidden="true" />
                  Revoke
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [isWrongNetwork]
  );

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Issued Registry"
        description="Search issued credentials, inspect or attach Merkle selective-disclosure claims, and execute on-chain revocations."
        breadcrumbs={[
          { label: "Issuer Studio", to: "/issuer" },
          { label: "Issued Registry" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <Link to="/issuer" className={cn(buttonVariants({ size: "sm" }))}>
            <Award className="size-4" aria-hidden="true" />
            Issue New Credential
          </Link>
        }
      />

      {/* Summary KPI + Distribution Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          <StatCard label="Total Issued" value={issuedList.length} icon={<FileBadge2 className="size-4" />} isDemo={IS_DEMO_MODE} />
          <StatCard label="Active" value={counts.active} icon={<ShieldCheck className="size-4" />} isDemo={IS_DEMO_MODE} />
          <StatCard label="Expiring (<14d)" value={counts.expiring} icon={<Layers className="size-4" />} isDemo={IS_DEMO_MODE} />
          <StatCard label="Revoked" value={counts.revoked} icon={<Ban className="size-4" />} isDemo={IS_DEMO_MODE} />
        </div>

        <section className="tc-card flex flex-col justify-between gap-3 lg:col-span-5" aria-label="Credential lifecycle distribution">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Lifecycle Breakdown</h2>
            <p className="text-xs text-muted-foreground">Live credential states across your registry.</p>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height={176} minWidth={0}>
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "0.75rem",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter registry by status">
        {(["All", "Active", "Expiring", "Expired", "Revoked"] as const).map((st) => (
          <Button
            key={st}
            size="xs"
            variant={statusFilter === st ? "default" : "outline"}
            onClick={() => setStatusFilter(st)}
          >
            {st}
          </Button>
        ))}
      </div>

      {revokeStage !== "idle" && (
        <TransactionStepper stage={revokeStage} txHash={revokeTxHash} error={revokeError} />
      )}

      {issuedQuery.isLoading ? (
        <TableSkeleton rows={5} />
      ) : issuedQuery.error ? (
        <ErrorState
          title="Could not load issued registry"
          message={errMsg(issuedQuery.error)}
          onRetry={() => issuedQuery.refetch()}
        />
      ) : (
        <DataTable
          data={filteredRows}
          columns={columns}
          searchPlaceholder="Filter by credential type, subject, or ID…"
          exportFilename="trustchain-issued-credentials"
          emptyTitle="No credentials match this filter"
          emptyDescription="Issue a credential from the Issuer Studio or select a different status filter."
          renderMobileCard={(cred) => {
            const state = getIssuerCredentialState(cred);
            return (
              <div className="space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{cred.credentialType}</p>
                    <p className="mt-0.5 text-muted-foreground tc-tabular">
                      Issued {formatDate(cred.issuedAt)} · Expires {formatDate(cred.expiresAt)}
                    </p>
                  </div>
                  <StatusPill status={state} />
                </div>
                <AddressChip address={cred.subject} />
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button size="xs" variant="outline" onClick={() => openClaimsDialog(cred)}>
                    Claims ({cred.claims?.length ?? 0})
                  </Button>
                  {state !== "Revoked" && (
                    <Button
                      size="xs"
                      variant="destructive"
                      disabled={isWrongNetwork}
                      onClick={() => setRevokeTarget(cred)}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </div>
            );
          }}
        />
      )}

      {/* Attach / Inspect Claims Dialog */}
      <Dialog open={Boolean(claimsTarget)} onOpenChange={(open) => !open && setClaimsTarget(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl rounded-2xl">
          <DialogHeader>
            <DialogTitle>{claimsTarget?.credentialType} — Claims &amp; Merkle Root</DialogTitle>
            <DialogDescription>
              Attach structured selective-disclosure claims so the credential holder can prove specific fields.
            </DialogDescription>
          </DialogHeader>

          {claimsTarget && (
            <div className="space-y-4">
              {claimsTarget.merkleRoot && <HashChip hash={claimsTarget.merkleRoot} label="Current Root" />}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-foreground">Editable Claim Leaves</h3>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setDraftClaims((prev) => [...prev, { key: `claim_${prev.length + 1}`, label: "", value: "" }])
                    }
                  >
                    <Plus className="size-3" aria-hidden="true" />
                    Add claim
                  </Button>
                </div>

                {draftClaims.map((row, idx) => (
                  <div key={`${idx}-${row.key}`} className="grid gap-2 sm:grid-cols-12">
                    <input
                      aria-label={`Edit claim ${idx + 1} key`}
                      placeholder="key"
                      value={row.key}
                      onChange={(e) =>
                        setDraftClaims((prev) => prev.map((c, i) => (i === idx ? { ...c, key: e.target.value } : c)))
                      }
                      className="tc-input font-mono text-xs sm:col-span-3"
                    />
                    <input
                      aria-label={`Edit claim ${idx + 1} label`}
                      placeholder="Label"
                      value={row.label}
                      onChange={(e) =>
                        setDraftClaims((prev) => prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)))
                      }
                      className="tc-input text-xs sm:col-span-4"
                    />
                    <input
                      aria-label={`Edit claim ${idx + 1} value`}
                      placeholder="Value"
                      value={row.value}
                      onChange={(e) =>
                        setDraftClaims((prev) => prev.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c)))
                      }
                      className="tc-input text-xs sm:col-span-4"
                    />
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete claim ${idx + 1}`}
                      onClick={() => setDraftClaims((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1"
                    >
                      <Trash2 className="size-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>

              {claimsTarget.claims && claimsTarget.claims.length > 0 && (
                <Suspense fallback={<CardListSkeleton count={1} />}>
                  <MerkleTreeView claims={claimsTarget.claims} merkleRoot={claimsTarget.merkleRoot} readOnly />
                </Suspense>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setClaimsTarget(null)}>
              Close
            </Button>
            <Button disabled={saveClaimsMutation.isPending} onClick={() => saveClaimsMutation.mutate()}>
              {saveClaimsMutation.isPending ? "Saving claims…" : "Save Claims & Update Root"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Confirmation */}
      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title={`Revoke "${revokeTarget?.credentialType ?? "credential"}"?`}
        description="Revocation is permanently recorded on-chain and invalidates all active share links for this credential."
        confirmLabel="Revoke on-chain"
        variant="destructive"
        isPending={revokeMutation.isPending}
        onConfirm={() => revokeTarget && revokeMutation.mutate(revokeTarget)}
      />
    </div>
  );
}
