import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { fetchAccessRisk, submitAccessIntent, syncAccessState } from "@/api/access";
import { IS_DEMO_MODE } from "@/api/client";
import type { AccessRequest, Resource, SensitivityLevel } from "@/api/schemas";
import { decodeResourceName, formatChainError, getAccessContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/hooks/useIdentity";
import { getApproverSignState } from "../lib/approvalState";
import {
  queryKeys,
  useAccessRiskQuery,
  useMyAccessRequestsQuery,
  usePendingApprovalsQuery,
  useResourcesQuery,
} from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { AccessTierLadder } from "@/components/shared/AccessTierLadder";
import { Countdown, ExpiryRing } from "@/components/shared/CountdownRing";
import { RiskGauge } from "@/components/shared/RiskGauge";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";

const DURATION_OPTIONS = [
  { hours: 1, label: "1 hour (quick task)" },
  { hours: 4, label: "4 hours (half day)" },
  { hours: 8, label: "8 hours (workday)" },
  { hours: 24, label: "24 hours (1 day)" },
  { hours: 72, label: "72 hours (3 days)" },
  { hours: 168, label: "168 hours (7 days)" },
] as const;

type TierFilter = "All" | SensitivityLevel;

function isExpiringSoon(expiresAt: string | null | undefined, minutes = 15): boolean {
  if (!expiresAt) return false;
  const remaining = new Date(expiresAt).getTime() - Date.now();
  return remaining > 0 && remaining <= minutes * 60_000;
}

export function AccessPage() {
  const qc = useQueryClient();
  const { address, isWrongNetwork } = useAuth();

  const resourcesQuery = useResourcesQuery(true);
  const myRequestsQuery = useMyAccessRequestsQuery(true);
  const pendingForMeQuery = usePendingApprovalsQuery(true);

  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<TierFilter>("All");

  // JIT request dialog state
  const [requestTarget, setRequestTarget] = useState<Resource | null>(null);
  const [durationHours, setDurationHours] = useState<number>(8);
  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  // Approver action state
  const [approverKey, setApproverKey] = useState<string | null>(null);

  const riskQuery = useAccessRiskQuery(requestTarget?.resourceId ?? null, Boolean(requestTarget));

  const resources = useMemo(() => resourcesQuery.data ?? [], [resourcesQuery.data]);
  const myRequests = useMemo(() => myRequestsQuery.data ?? [], [myRequestsQuery.data]);
  const pendingForMe = useMemo(() => pendingForMeQuery.data ?? [], [pendingForMeQuery.data]);

  // Map latest request per resourceId for quick status lookup in catalogue
  const latestByResource = useMemo(() => {
    const map = new Map<string, AccessRequest>();
    for (const req of myRequests) {
      if (!map.has(req.resourceId)) {
        map.set(req.resourceId, req);
      }
    }
    return map;
  }, [myRequests]);

  const activeGrants = useMemo(
    () =>
      myRequests.filter(
        (r) => r.currentlyGranted && (!r.expiresAt || new Date(r.expiresAt).getTime() > Date.now())
      ),
    [myRequests]
  );

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((res) => {
      if (tierFilter !== "All" && res.sensitivityLevel !== tierFilter) return false;
      if (!q) return true;
      const name = decodeResourceName(res.resourceId).toLowerCase();
      return name.includes(q) || res.sensitivityLevel.toLowerCase().includes(q);
    });
  }, [resources, search, tierFilter]);

  const openRequestDialog = (resource: Resource) => {
    setRequestTarget(resource);
    setDurationHours(resource.sensitivityLevel === "Critical" ? 4 : 8);
    setTxStage("idle");
    setTxHash(null);
    setTxError(null);
  };

  const closeRequestDialog = (open: boolean) => {
    if (txStage === "preparing" || txStage === "wallet" || txStage === "confirming") return;
    if (!open) setRequestTarget(null);
  };

  const requestMutation = useMutation({
    mutationFn: async ({ resource, hours }: { resource: Resource; hours: number }) => {
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      const risk = await fetchAccessRisk(resource.resourceId);
      if (risk.decision === "Deny") {
        throw new Error(
          `Blocked by Zero Trust risk engine (score ${risk.score}/100): ${
            risk.signals[0] ?? "Policy denial"
          }`
        );
      }

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        await submitAccessIntent(resource.resourceId, hours).catch(() => {});
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setTxHash(`0xdemo${resource.resourceId.slice(2, 14).padEnd(12, "0")}`);
        setTxStage("done");
        return resource;
      }

      setTxStage("wallet");
      const contract = await getAccessContract(true);
      const tx = await contract.requestAccess(resource.resourceId);
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await submitAccessIntent(resource.resourceId, hours).catch(() => {});
      await syncAccessState({ resourceId: resource.resourceId, requester: address ?? undefined }).catch(() => {});
      setTxStage("done");
      return resource;
    },
    onSuccess: (resource) => {
      const name = decodeResourceName(resource.resourceId);
      toast.success(
        resource.sensitivityLevel === "Normal"
          ? `Access granted automatically for ${name}`
          : `Access request submitted for ${name}`
      );
      qc.invalidateQueries({ queryKey: queryKeys.myRequests });
      qc.invalidateQueries({ queryKey: queryKeys.pendingApprovals });
      qc.invalidateQueries({ queryKey: queryKeys.activeGrants });
      qc.invalidateQueries({ queryKey: queryKeys.resources });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const decideMutation = useMutation({
    mutationFn: async ({ req, approve }: { req: AccessRequest; approve: boolean }) => {
      const key = `${req.resourceId}:${req.requester}`;
      setApproverKey(key);

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        await new Promise((r) => setTimeout(r, 350));
        return { req, approve };
      }

      const contract = await getAccessContract(true);
      const tx = await (approve
        ? contract.approveAccess(req.resourceId, req.requester)
        : contract.denyAccess(req.resourceId, req.requester));
      await tx.wait();
      await syncAccessState({ resourceId: req.resourceId, requester: req.requester }).catch(() => {});
      return { req, approve };
    },
    onSuccess: ({ req, approve }) => {
      setApproverKey(null);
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
      setApproverKey(null);
      toast.error(formatChainError(err) || errMsg(err));
    },
  });

  const isBusy = txStage === "preparing" || txStage === "wallet" || txStage === "confirming";

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Resource Access"
        description="Request just-in-time access to protected resources, monitor grant countdowns, and act on designated approval requests."
        breadcrumbs={[
          { label: "Member Workspace", to: "/dashboard" },
          { label: "Resource Access" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground tc-tabular">
              <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
              {activeGrants.length} active grant{activeGrants.length === 1 ? "" : "s"}
            </span>
            {pendingForMe.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning-border bg-warning-bg px-3 py-1 text-xs font-medium text-warning-foreground tc-tabular">
                <Clock className="size-3.5" aria-hidden="true" />
                {pendingForMe.length} awaiting your sign-off
              </span>
            )}
          </div>
        }
      />

      <Tabs defaultValue="catalogue" className="space-y-4">
        <TabsList>
          <TabsTrigger value="catalogue">Resource Catalogue ({resources.length})</TabsTrigger>
          <TabsTrigger value="grants">My Grants &amp; Requests ({myRequests.length})</TabsTrigger>
          <TabsTrigger value="approvals">
            Waiting for Your Approval ({pendingForMe.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Resource Catalogue */}
        <TabsContent value="catalogue" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search protected resources…"
                aria-label="Search protected resources"
                className="h-9 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-sm outline-none transition-colors focus:border-primary"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter resources by sensitivity tier">
              {(["All", "Normal", "Sensitive", "Critical"] as const).map((tier) => (
                <Button
                  key={tier}
                  size="xs"
                  variant={tierFilter === tier ? "default" : "outline"}
                  onClick={() => setTierFilter(tier)}
                >
                  {tier}
                </Button>
              ))}
            </div>
          </div>

          {resourcesQuery.isLoading ? (
            <CardListSkeleton count={3} />
          ) : resourcesQuery.error ? (
            <ErrorState message={errMsg(resourcesQuery.error)} onRetry={() => resourcesQuery.refetch()} />
          ) : filteredResources.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="size-5" />}
              title={search || tierFilter !== "All" ? "No matching resources" : "No protected resources registered"}
              description="Ask your administrator to register resources on-chain, or clear your active search filters."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredResources.map((res) => {
                const name = decodeResourceName(res.resourceId);
                const latest = latestByResource.get(res.resourceId);
                const active = Boolean(
                  latest?.currentlyGranted &&
                    (!latest.expiresAt || new Date(latest.expiresAt).getTime() > Date.now())
                );
                const expiringSoon = active && isExpiringSoon(latest?.expiresAt, 15);
                const isPending = latest?.status === "Pending";

                return (
                  <article key={res.resourceId} className="tc-card flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="truncate text-base font-semibold text-foreground">{name}</h2>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {res.sensitivityLevel === "Normal"
                              ? "Auto-granted when identity and attributes match policy"
                              : res.sensitivityLevel === "Sensitive"
                                ? "Requires 1 designated approver wallet signature"
                                : "Dual-control resource requiring 2 distinct approver signatures"}
                          </p>
                        </div>
                        <StatusPill status={res.sensitivityLevel} />
                      </div>

                      <AccessTierLadder
                        level={res.sensitivityLevel}
                        approver1={res.approver1}
                        approver2={res.approver2}
                        approvedBy1={latest?.approvedByApprover1}
                        approvedBy2={latest?.approvedByApprover2}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
                      <div className="flex items-center gap-2 text-xs">
                        {active && latest?.expiresAt ? (
                          <>
                            <StatusPill status="Granted" />
                            <Countdown expiresAt={latest.expiresAt} />
                            {expiringSoon && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-warning-border bg-warning-bg px-2 py-0.5 text-[11px] font-medium text-warning-foreground">
                                <AlertTriangle className="size-3" aria-hidden="true" />
                                Expiring soon
                              </span>
                            )}
                          </>
                        ) : latest ? (
                          <StatusPill status={latest.status} />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-muted-foreground">
                            <Shield className="size-3.5" aria-hidden="true" />
                            No active grant
                          </span>
                        )}
                      </div>

                      <Button
                        size="sm"
                        variant={active && !expiringSoon ? "outline" : "default"}
                        disabled={isPending || isWrongNetwork || res.onChainExists === false}
                        onClick={() => openRequestDialog(res)}
                      >
                        {isPending
                          ? "Approval pending"
                          : expiringSoon || active
                            ? "Extend / Re-request"
                            : "Request access"}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: My Grants & Requests */}
        <TabsContent value="grants" className="space-y-5">
          {myRequestsQuery.isLoading ? (
            <CardListSkeleton count={3} />
          ) : myRequestsQuery.error ? (
            <ErrorState message={errMsg(myRequestsQuery.error)} onRetry={() => myRequestsQuery.refetch()} />
          ) : (
            <>
              <section className="space-y-3">
                <h2 className="tc-section-title">Active Time-Bounded Grants</h2>
                {activeGrants.length === 0 ? (
                  <EmptyState
                    icon={<Clock className="size-5" />}
                    title="No active resource grants"
                    description="Request access from the Resource Catalogue tab to obtain a time-limited on-chain grant."
                  />
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {activeGrants.map((grant) => {
                      const res = resources.find((r) => r.resourceId === grant.resourceId);
                      const soon = isExpiringSoon(grant.expiresAt, 15);
                      return (
                        <article
                          key={`${grant.resourceId}-${grant.requestedAt ?? "active"}`}
                          className="tc-card flex flex-wrap items-center justify-between gap-4"
                        >
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-semibold text-foreground">
                                {decodeResourceName(grant.resourceId)}
                              </h3>
                              <StatusPill status="Granted" />
                              {soon && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-warning-border bg-warning-bg px-2 py-0.5 text-[11px] font-medium text-warning-foreground">
                                  <AlertTriangle className="size-3" aria-hidden="true" />
                                  Under 15m left
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              Granted {grant.decidedAt ? formatDateTime(grant.decidedAt) : "recently"} · Expires{" "}
                              {grant.expiresAt ? formatDateTime(grant.expiresAt) : "Never"}
                            </p>
                            {soon && res && (
                              <Button
                                size="xs"
                                variant="outline"
                                className="mt-1"
                                onClick={() => openRequestDialog(res)}
                              >
                                <RefreshCw className="size-3" aria-hidden="true" />
                                One-click re-request
                              </Button>
                            )}
                          </div>
                          <ExpiryRing
                            issuedAt={grant.decidedAt ?? grant.requestedAt}
                            expiresAt={grant.expiresAt ?? null}
                            size={60}
                          />
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h2 className="tc-section-title">All My Access Requests</h2>
                {myRequests.length === 0 ? (
                  <EmptyState
                    title="No request history"
                    description="Your on-chain access requests will appear here with approval progress and risk context."
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {myRequests.map((req) => {
                      const res = resources.find((r) => r.resourceId === req.resourceId);
                      return (
                        <li
                          key={req._id ?? `${req.resourceId}-${req.requestedAt}`}
                          className="tc-card space-y-3 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-foreground">
                                {decodeResourceName(req.resourceId)}
                              </span>
                              <StatusPill status={req.status} />
                              {res && <StatusPill status={res.sensitivityLevel} />}
                            </div>
                            <span className="text-xs text-muted-foreground tc-tabular">
                              {req.requestedAt ? formatDateTime(req.requestedAt) : "Pending timestamp"}
                            </span>
                          </div>
                          {res && res.sensitivityLevel !== "Normal" && (
                            <AccessTierLadder
                              level={res.sensitivityLevel}
                              approver1={res.approver1}
                              approver2={res.approver2}
                              approvedBy1={req.approvedByApprover1}
                              approvedBy2={req.approvedByApprover2}
                              compact
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}
        </TabsContent>

        {/* TAB 3: Waiting for your approval */}
        <TabsContent value="approvals" className="space-y-4">
          {pendingForMeQuery.isLoading ? (
            <CardListSkeleton count={2} />
          ) : pendingForMeQuery.error ? (
            <ErrorState message={errMsg(pendingForMeQuery.error)} onRetry={() => pendingForMeQuery.refetch()} />
          ) : pendingForMe.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="size-5" />}
              title="No requests waiting for your approval"
              description="When another member requests access to a Sensitive or Critical resource where you are a designated approver, it will appear here for on-chain sign-off."
            />
          ) : (
            <ul className="space-y-3">
              {pendingForMe.map((req) => {
                const res = resources.find((r) => r.resourceId === req.resourceId);
                const key = `${req.resourceId}:${req.requester}`;
                const acting = approverKey === key && decideMutation.isPending;
                const signState = getApproverSignState(req, res, address, acting);

                return (
                  <li key={req._id ?? key} className="tc-card space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-foreground">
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

                    {res && (
                      <AccessTierLadder
                        level={res.sensitivityLevel}
                        approver1={res.approver1}
                        approver2={res.approver2}
                        approvedBy1={req.approvedByApprover1}
                        approvedBy2={req.approvedByApprover2}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>

      {/* JIT Access Request Dialog */}
      <Dialog open={Boolean(requestTarget)} onOpenChange={closeRequestDialog}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Request Just-in-Time Access:{" "}
              {requestTarget ? decodeResourceName(requestTarget.resourceId) : ""}
            </DialogTitle>
            <DialogDescription>
              Zero Trust access grants are strictly time-bounded and require your MetaMask wallet signature.
            </DialogDescription>
          </DialogHeader>

          {requestTarget && (
            <div className="space-y-4">
              <AccessTierLadder
                level={requestTarget.sensitivityLevel}
                approver1={requestTarget.approver1}
                approver2={requestTarget.approver2}
                compact
              />

              <div className="space-y-1.5">
                <label htmlFor="jit-duration" className="text-xs font-medium text-foreground">
                  Requested Grant Duration
                </label>
                <select
                  id="jit-duration"
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  disabled={isBusy}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                >
                  {DURATION_OPTIONS.map((opt) => (
                    <option key={opt.hours} value={opt.hours}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {riskQuery.isLoading ? (
                <CardListSkeleton count={1} />
              ) : riskQuery.data ? (
                <RiskGauge score={riskQuery.data.score} signals={riskQuery.data.signals} />
              ) : null}

              {txStage !== "idle" && (
                <TransactionStepper stage={txStage} txHash={txHash} error={txError} />
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => closeRequestDialog(false)} disabled={isBusy}>
              {txStage === "done" ? "Close" : "Cancel"}
            </Button>
            {txStage !== "done" && requestTarget && (
              <Button
                disabled={isBusy || isWrongNetwork || riskQuery.data?.decision === "Deny"}
                onClick={() => requestMutation.mutate({ resource: requestTarget, hours: durationHours })}
              >
                {isBusy ? "Processing…" : "Sign & Submit Request"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
