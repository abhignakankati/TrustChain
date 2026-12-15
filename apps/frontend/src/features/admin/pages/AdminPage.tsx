import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { keccak256, toUtf8Bytes } from "ethers";
import { CheckCircle2, KeyRound, Shield, ShieldCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { IS_DEMO_MODE } from "@/api/client";
import { syncChainIndex } from "@/api/users";
import { formatChainError, getIdentityContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg, useIdentity } from "@/hooks/useIdentity";
import { queryKeys, useAuditAnalyticsQuery, usePendingUsersQuery } from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { EmptyState } from "@/components/shared/EmptyState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";

export function AdminPage() {
  const qc = useQueryClient();
  const { address, isWrongNetwork } = useAuth();
  const { data: identity, isLoading: identityLoading, error: identityError } = useIdentity();

  const [approved, setApproved] = useState<string[]>([]);
  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const isActiveAdmin = identity?.role === "admin" && identity?.status === "Active";

  const pending = usePendingUsersQuery(isActiveAdmin);
  const analytics = useAuditAnalyticsQuery(isActiveAdmin && pending.isSuccess);

  const activateAdmin = useMutation({
    mutationFn: async () => {
      if (!address) throw new Error("Wallet not connected");
      const contract = await getIdentityContract(true);
      if (identity?.status === "None") {
        const refHash = keccak256(toUtf8Bytes("bootstrap-admin"));
        await (await contract.registerIdentity(refHash)).wait();
      }
      await (await contract.approveIdentity(address)).wait();
    },
    onSuccess: async () => {
      toast.success("Admin identity activated on-chain");
      await qc.invalidateQueries({ queryKey: ["identity"] });
      await qc.invalidateQueries({ queryKey: queryKeys.pendingUsers });
    },
    onError: (err) => toast.error(formatChainError(err) || errMsg(err)),
  });

  const approve = useMutation({
    mutationFn: async (wallet: string) => {
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 300));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 300));
        setTxHash(`0xdemoapprove${wallet.slice(2, 10)}`);
        setTxStage("done");
        return wallet;
      }

      setTxStage("wallet");
      const contract = await getIdentityContract(true);
      const tx = await contract.approveIdentity(wallet);
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await syncChainIndex().catch(() => {});
      setTxStage("done");
      return wallet;
    },
    onSuccess: (wallet) => {
      setApproved((a) => [...a, wallet]);
      toast.success("Identity approved on-chain");
      qc.invalidateQueries({ queryKey: queryKeys.pendingUsers });
      qc.invalidateQueries({ queryKey: queryKeys.allUsers });
      qc.invalidateQueries({ queryKey: queryKeys.auditAnalytics });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const rows = useMemo(
    () => (pending.data ?? []).filter((p) => p.walletAddress && !approved.includes(p.walletAddress)),
    [pending.data, approved]
  );

  if (identityLoading) {
    return (
      <div className="tc-page space-y-4">
        <p className="text-sm text-muted-foreground">Checking admin identity…</p>
        <CardListSkeleton count={2} />
      </div>
    );
  }

  if (identityError) {
    return (
      <div className="tc-page">
        <div role="alert" className="tc-alert-error">
          {errMsg(identityError)}
        </div>
      </div>
    );
  }

  if (identity && identity.role !== "admin") {
    return (
      <div className="tc-page">
        <div role="alert" className="tc-alert-error">
          This page is for administrators only.
        </div>
      </div>
    );
  }

  if (identity && identity.role === "admin" && identity.status !== "Active") {
    const canSelfActivate = identity.status === "None" || identity.status === "Pending";
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="tc-card space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Activate admin identity</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your wallet holds <code className="font-mono">ADMIN_ROLE</code>, but its on-chain identity status is{" "}
            <strong>{identity.status}</strong>. Zero Trust checks require an Active on-chain identity before viewing
            pending approvals.
          </p>
          {activateAdmin.error && (
            <div role="alert" className="tc-alert-error">
              {errMsg(activateAdmin.error)}
            </div>
          )}
          {canSelfActivate ? (
            <Button disabled={activateAdmin.isPending} onClick={() => activateAdmin.mutate()}>
              {activateAdmin.isPending ? "Activating in MetaMask…" : "Register & activate admin identity"}
            </Button>
          ) : (
            <div role="alert" className="tc-alert-error">
              This admin identity is {identity.status.toLowerCase()} and cannot be self-activated.
            </div>
          )}
        </div>
      </div>
    );
  }

  const kpis = analytics.data?.kpis;

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Pending approvals"
        description="Review onboarding applicants and sign on-chain identity activation transactions from your admin wallet."
        breadcrumbs={[{ label: "Admin Console" }, { label: "Pending Approvals" }]}
        isDemo={IS_DEMO_MODE}
        actions={<StatusPill status="Active" label="Admin Wallet Ready" />}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Waiting for Approval"
          value={rows.length}
          hint="Applicants in queue"
          icon={<Users className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Active Identities"
          value={kpis?.activeUsers ?? "—"}
          hint="Verified on-chain accounts"
          icon={<ShieldCheck className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Active Access Grants"
          value={kpis?.activeGrants ?? "—"}
          hint="Live time-bounded permissions"
          icon={<KeyRound className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Indexed Audit Events"
          value={kpis?.totalAuditEvents ?? "—"}
          hint="Cross-contract event records"
          icon={<Shield className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
      </div>

      {txStage !== "idle" && <TransactionStepper stage={txStage} txHash={txHash} error={txError} />}

      {approve.error && (
        <div role="alert" className="tc-alert-error">
          {errMsg(approve.error)}
        </div>
      )}
      {pending.error && (
        <div role="alert" className="tc-alert-error">
          {errMsg(pending.error)}
        </div>
      )}

      {pending.isLoading ? (
        <CardListSkeleton count={3} />
      ) : pending.data && rows.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="size-5" />}
          title="No one is waiting for approval"
          description="New user registrations submitted through /register will appear here for on-chain activation."
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((p) => (
            <li
              key={p._id ?? p.walletAddress}
              className="tc-card flex flex-wrap items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-foreground">{p.name}</p>
                  <StatusPill status="Pending" />
                  {p.department && (
                    <span className="rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs text-muted-foreground">
                      {p.department}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <AddressChip address={p.walletAddress!} />
                  {p.createdAt && <span className="tc-tabular">· Applied {formatDateTime(p.createdAt)}</span>}
                </div>
              </div>

              <Button
                size="sm"
                disabled={approve.isPending || isWrongNetwork}
                onClick={() => approve.mutate(p.walletAddress!)}
              >
                <CheckCircle2 className="size-4" aria-hidden="true" />
                {approve.isPending && approve.variables === p.walletAddress ? "Approving…" : "Approve on-chain"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
