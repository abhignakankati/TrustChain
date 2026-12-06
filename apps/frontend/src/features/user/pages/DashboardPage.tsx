import { Link } from "react-router-dom";
import { Activity, ArrowRight, FileBadge2, KeyRound, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useIdentity, errMsg } from "@/hooks/useIdentity";
import {
  useActiveSessionsQuery,
  useMyAccessRequestsQuery,
  useMyActivityQuery,
  useMyCredentialsQuery,
} from "@/hooks/useQueries";
import { decodeResourceName } from "@/chain/contracts";
import { formatDateTime } from "@/lib/format";
import { IS_DEMO_MODE } from "@/api/client";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { ExpiryRing } from "@/components/shared/CountdownRing";
import { SecurityPostureRing, type PostureCheck } from "@/components/shared/SecurityPostureRing";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton, StatGridSkeleton } from "@/components/shared/SkeletonSet";
import { getCredentialState } from "../lib/credentialStatus";
import { cn } from "@/lib/utils";

export function DashboardPage() {
  const { address, isWrongNetwork } = useAuth();
  const { data: identity } = useIdentity();

  const creds = useMyCredentialsQuery(true);
  const requests = useMyAccessRequestsQuery(true);
  const activity = useMyActivityQuery({ limit: 5, skip: 0 }, true);
  const sessions = useActiveSessionsQuery(true);

  const credList = creds.data ?? [];
  const activeCredCount = credList.filter((c) => getCredentialState(c) === "Active").length;
  const expiringCredCount = credList.filter((c) => getCredentialState(c) === "Expiring").length;
  const grantedAccess = (requests.data ?? []).filter((r) => r.currentlyGranted);
  const pendingAccessCount = (requests.data ?? []).filter((r) => r.status === "Pending").length;

  const postureChecks: PostureCheck[] = [
    {
      id: "identity",
      label: "On-chain identity active",
      passed: identity?.status === "Active",
      hint: "Complete registration and admin approval to unlock protected workspaces.",
    },
    {
      id: "network",
      label: "Connected to expected network",
      passed: !isWrongNetwork,
      hint: "Switch MetaMask to the TrustChain network.",
    },
    {
      id: "expiring",
      label: "No credentials expiring within 14 days",
      passed: expiringCredCount === 0,
      hint: `${expiringCredCount} credential(s) expiring soon—request renewal from your issuer.`,
    },
    {
      id: "sessions",
      label: "Single active SIWE session",
      passed: (sessions.data?.length ?? 1) <= 2,
      hint: "Review active sessions on your Profile page and revoke unused devices.",
    },
  ];

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Dashboard"
        description="Your live on-chain identity summary, credential wallet, and Just-in-Time access grants."
        breadcrumbs={[{ label: "Member Workspace" }, { label: "Dashboard" }]}
        isDemo={IS_DEMO_MODE}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {address && <AddressChip address={address} label="Wallet" />}
            <Link to="/access" className={cn(buttonVariants({ size: "sm" }))}>
              Request Access
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      {/* KPI Row */}
      {creds.isLoading || requests.isLoading ? (
        <StatGridSkeleton count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Active Credentials"
            value={activeCredCount}
            hint={`${credList.length} total in wallet`}
            icon={<FileBadge2 className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
          <StatCard
            label="Expiring Soon"
            value={expiringCredCount}
            hint="Within 14 days"
            icon={<ShieldCheck className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
          <StatCard
            label="Active Grants"
            value={grantedAccess.length}
            hint={`${pendingAccessCount} pending approval`}
            icon={<KeyRound className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
          <StatCard
            label="My Audit Events"
            value={activity.data?.total ?? 0}
            hint="On-chain indexed actions"
            icon={<Activity className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
        </div>
      )}

      {/* Security Posture Score */}
      <SecurityPostureRing checks={postureChecks} />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Active Grants with Countdown Rings */}
        <section className="tc-card space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="tc-section-title">Active Access Grants</h2>
              <p className="text-xs text-muted-foreground">Just-in-Time countdowns warn under 15 minutes.</p>
            </div>
            <Link to="/access" className={cn(buttonVariants({ variant: "outline", size: "xs" }))}>
              Manage
            </Link>
          </div>

          {requests.isLoading ? (
            <CardListSkeleton count={2} />
          ) : requests.error ? (
            <ErrorState message={errMsg(requests.error)} onRetry={() => requests.refetch()} />
          ) : grantedAccess.length === 0 ? (
            <EmptyState
              title="No active access grants"
              description="Request access to Normal, Sensitive, or Critical resources from the Resource Access catalogue."
              action={
                <Link to="/access" className={cn(buttonVariants({ size: "sm" }))}>
                  Browse Resources
                </Link>
              }
            />
          ) : (
            <ul className="space-y-3">
              {grantedAccess.map((grant) => (
                <li
                  key={grant.resourceId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-sm text-foreground">{decodeResourceName(grant.resourceId)}</p>
                    <StatusPill status="Granted" />
                  </div>
                  <ExpiryRing
                    issuedAt={grant.decidedAt ?? grant.requestedAt}
                    expiresAt={grant.expiresAt ?? null}
                    size={48}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recent Activity */}
        <section className="tc-card space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="tc-section-title">Recent Activity</h2>
              <p className="text-xs text-muted-foreground">Immutable events recorded for your wallet.</p>
            </div>
            <Link to="/activity" className={cn(buttonVariants({ variant: "outline", size: "xs" }))}>
              View all
            </Link>
          </div>

          {activity.isLoading ? (
            <CardListSkeleton count={3} />
          ) : activity.error ? (
            <ErrorState message={errMsg(activity.error)} onRetry={() => activity.refetch()} />
          ) : (activity.data?.logs.length ?? 0) === 0 ? (
            <EmptyState
              title="No indexed events yet"
              description="Identity registrations, credential issuances, and access approvals appear here."
            />
          ) : (
            <ul className="space-y-2.5">
              {activity.data!.logs.map((log) => (
                <li
                  key={`${log.transactionHash}:${log.logIndex}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/30 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-foreground">{log.eventName}</p>
                    <p className="text-muted-foreground">
                      {log.contractName} · Block #{log.blockNumber}
                    </p>
                  </div>
                  <span className="text-muted-foreground tc-tabular">{formatDateTime(log.timestamp)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
