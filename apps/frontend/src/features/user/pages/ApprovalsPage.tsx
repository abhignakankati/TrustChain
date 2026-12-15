import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Shield, ShieldAlert, UserCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { syncAccessState } from "@/api/access";
import { IS_DEMO_MODE } from "@/api/client";
import type { AccessRequest } from "@/api/schemas";
import { decodeResourceName, formatChainError, getAccessContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, usePendingApprovalsQuery, useResourcesQuery } from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { getApproverSignState } from "../lib/approvalState";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { AccessTierLadder } from "@/components/shared/AccessTierLadder";
import { RiskGauge } from "@/components/shared/RiskGauge";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";

export function ApprovalsPage() {
  const qc = useQueryClient();
  const { address, isWrongNetwork } = useAuth();

  const pendingQuery = usePendingApprovalsQuery(true);
  const resourcesQuery = useResourcesQuery(true);

  const [actingKey, setActingKey] = useState<string | null>(null);
  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const pending = useMemo(() => pendingQuery.data ?? [], [pendingQuery.data]);
  const resources = useMemo(() => resourcesQuery.data ?? [], [resourcesQuery.data]);

  const governedResources = useMemo(() => {
    const me = address?.toLowerCase();
    if (!me) return [];
    return resources.filter(
      (r) => r.approver1?.toLowerCase() === me || r.approver2?.toLowerCase() === me
    );
  }, [resources, address]);

  const criticalCount = useMemo(
    () => governedResources.filter((r) => r.sensitivityLevel === "Critical").length,
    [governedResources]
  );

  const decideMutation = useMutation({
    mutationFn: async ({ req, approve }: { req: AccessRequest; approve: boolean }) => {
      const key = `${req.resourceId}:${req.requester}`;
      setActingKey(key);
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setTxHash(`0xdemo${approve ? "approve" : "deny"}${req.resourceId.slice(2, 10)}`);
        setTxStage("done");
        return { req, approve };
      }

      setTxStage("wallet");
      const contract = await getAccessContract(true);
      const tx = await (approve
        ? contract.approveAccess(req.resourceId, req.requester)
        : contract.denyAccess(req.resourceId, req.requester));
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await syncAccessState({ resourceId: req.resourceId, requester: req.requester }).catch(() => {});
      setTxStage("done");
      return { req, approve };
    },
    onSuccess: ({ req, approve }) => {
      setActingKey(null);
      toast.success(
        approve
          ? `Approved access for ${decodeResourceName(req.resourceId)}`
          : `Denied access for ${decodeResourceName(req.resourceId)}`
      );
      qc.invalidateQueries({ queryKey: queryKeys.pendingApprovals });
      qc.invalidateQueries({ queryKey: queryKeys.myRequests });
      qc.invalidateQueries({ queryKey: queryKeys.activeGrants });
      qc.invalidateQueries({ queryKey: queryKeys.resources });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setActingKey(null);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Designated Approvals"
        description="Review Zero Trust risk assessments and sign on-chain approvals or denials for Sensitive and Critical resources."
        breadcrumbs={[
          { label: "Member Workspace", to: "/dashboard" },
          { label: "Approvals" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground tc-tabular">
            <UserCheck className="size-3.5 text-primary" aria-hidden="true" />
            {pending.length} pending request{pending.length === 1 ? "" : "s"}
          </span>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Waiting for Your Sign-off"
          value={pending.length}
          hint="Live approval queue"
          icon={<Clock className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Governed Resources"
          value={governedResources.length}
          hint="Where your wallet is approver"
          icon={<Shield className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Dual-Control Critical"
          value={criticalCount}
          hint="Requires 2 distinct signatures"
          icon={<ShieldAlert className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
      </div>

      {txStage !== "idle" && <TransactionStepper stage={txStage} txHash={txHash} error={txError} />}

      <section className="space-y-3">
        <h2 className="tc-section-title">Pending Approval Queue</h2>

        {pendingQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : pendingQuery.error ? (
          <ErrorState message={errMsg(pendingQuery.error)} onRetry={() => pendingQuery.refetch()} />
        ) : pending.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="size-5" />}
            title="All caught up — no requests waiting"
            description="When a member requests a Sensitive or Critical resource where you are designated as Approver 1 or 2, it will appear here."
          />
        ) : (
          <ul className="space-y-4">
            {pending.map((req) => {
              const res = resources.find((r) => r.resourceId === req.resourceId);
              const key = `${req.resourceId}:${req.requester}`;
              const acting = actingKey === key && decideMutation.isPending;
              const signState = getApproverSignState(req, res, address, acting);

              return (
                <li key={req._id ?? key} className="tc-card space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-foreground">
                          {decodeResourceName(req.resourceId)}
                        </h3>
                        {res && <StatusPill status={res.sensitivityLevel} />}
                        <StatusPill status={req.status} />
                        {signState.notOnChain && <StatusPill status="Warning" label="Stale off-chain" />}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>Requester:</span>
                        <AddressChip address={req.requester} />
                        {req.requestedAt && (
                          <span className="tc-tabular">· Requested {formatDateTime(req.requestedAt)}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={acting || isWrongNetwork || !signState.canDeny}
                        onClick={() => decideMutation.mutate({ req, approve: false })}
                      >
                        <XCircle className="size-4 text-danger" aria-hidden="true" />
                        Deny
                      </Button>
                      <Button
                        size="sm"
                        disabled={acting || isWrongNetwork || !signState.canApprove}
                        onClick={() => decideMutation.mutate({ req, approve: true })}
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        {signState.approveLabel}
                      </Button>
                    </div>
                  </div>

                  {signState.notice && (
                    <p
                      role="status"
                      className={signState.notOnChain ? "tc-alert-error text-xs" : "text-xs text-muted-foreground"}
                    >
                      {signState.notice}
                    </p>
                  )}

                  <div className="grid gap-4 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                      {res && (
                        <AccessTierLadder
                          level={res.sensitivityLevel}
                          approver1={res.approver1}
                          approver2={res.approver2}
                          approvedBy1={req.approvedByApprover1}
                          approvedBy2={req.approvedByApprover2}
                        />
                      )}
                    </div>
                    {typeof req.riskScore === "number" && (
                      <div className="rounded-xl border border-border bg-secondary/30 p-3.5 lg:col-span-5">
                        <RiskGauge score={req.riskScore} signals={req.riskSignals ?? []} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {governedResources.length > 0 && (
        <section className="space-y-3">
          <h2 className="tc-section-title">Resources Under Your Stewardship ({governedResources.length})</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {governedResources.map((res) => (
              <article key={res.resourceId} className="tc-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-foreground">{decodeResourceName(res.resourceId)}</h3>
                  <StatusPill status={res.sensitivityLevel} />
                </div>
                <AccessTierLadder
                  level={res.sensitivityLevel}
                  approver1={res.approver1}
                  approver2={res.approver2}
                  compact
                />
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
