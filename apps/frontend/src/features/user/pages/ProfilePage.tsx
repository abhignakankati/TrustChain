import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  KeyRound,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { revokeSessionByFamily } from "@/api/auth";
import { IS_DEMO_MODE } from "@/api/client";
import { decodeResourceName } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg, useIdentity } from "@/hooks/useIdentity";
import {
  queryKeys,
  useActiveSessionsQuery,
  useMyProfileQuery,
  useResourcesQuery,
} from "@/hooks/useQueries";
import { useZeroTrustChecks } from "@/hooks/useZeroTrustChecks";
import { formatDateTime } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddressChip } from "@/components/shared/AddressChip";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { StatusPill } from "@/components/shared/StatusPill";
import { Countdown } from "@/components/shared/CountdownRing";
import { AccessTierLadder } from "@/components/shared/AccessTierLadder";
import { IdentityLifecycleDiagram } from "@/components/shared/IdentityLifecycleDiagram";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { cn } from "@/lib/utils";

function readJwtExpiryIso(): string | null {
  try {
    const token = localStorage.getItem("iam_jwt");
    if (!token) return null;
    const payload = JSON.parse(atob(token.split(".")[1]));
    return typeof payload.exp === "number" ? new Date(payload.exp * 1000).toISOString() : null;
  } catch {
    return null;
  }
}

export function ProfilePage() {
  const qc = useQueryClient();
  const { address, chainId, isWrongNetwork, discoveredWallets, switchNetwork, signOut } = useAuth();
  const { data: identity } = useIdentity();
  const profileQuery = useMyProfileQuery(true);
  const sessionsQuery = useActiveSessionsQuery(true);
  const resourcesQuery = useResourcesQuery(true);
  const ztChecks = useZeroTrustChecks();

  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);

  const revokeSession = useMutation({
    mutationFn: (familyId: string) => revokeSessionByFamily(familyId),
    onSuccess: () => {
      setRevokeTargetId(null);
      toast.success("SIWE session revoked");
      qc.invalidateQueries({ queryKey: queryKeys.sessions });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeOtherSessions = useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(ids.map((id) => revokeSessionByFamily(id)));
    },
    onSuccess: () => {
      setRevokeOthersOpen(false);
      toast.success("All other SIWE sessions revoked");
      qc.invalidateQueries({ queryKey: queryKeys.sessions });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const handleRefreshIdentity = async () => {
    await qc.invalidateQueries({ queryKey: ["identity"] });
    await qc.invalidateQueries({ queryKey: queryKeys.me });
    toast.success("Live on-chain identity state refreshed");
  };

  const profile = profileQuery.data;
  const jwtExpiryIso = useMemo(() => readJwtExpiryIso(), []);
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const otherSessionIds = useMemo(
    () => sessions.filter((s) => !s.current).map((s) => s.id),
    [sessions]
  );

  const governedResources = useMemo(() => {
    const me = address?.toLowerCase();
    if (!me) return [];
    return (resourcesQuery.data ?? []).filter(
      (r) => r.approver1?.toLowerCase() === me || r.approver2?.toLowerCase() === me
    );
  }, [resourcesQuery.data, address]);

  const walletProviderName = discoveredWallets[0]?.name ?? "Injected Web3 Wallet";

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Profile & Security"
        description="Inspect your decentralized identity profile, active SIWE authentication sessions, approval authority, and continuous Zero Trust checks."
        breadcrumbs={[
          { label: "Member Workspace", to: "/dashboard" },
          { label: "Profile & Security" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleRefreshIdentity}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Refresh Identity
            </Button>
            <Button size="sm" variant="outline" onClick={() => signOut()}>
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        }
      />

      {/* Identity Overview + Lifecycle */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="tc-card space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="size-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">Decentralized Identity</h2>
            </div>
            {identity && <StatusPill status={identity.status} />}
          </div>

          {profileQuery.isLoading ? (
            <CardListSkeleton count={1} />
          ) : profileQuery.error ? (
            <ErrorState message={errMsg(profileQuery.error)} onRetry={() => profileQuery.refetch()} />
          ) : (
            <dl className="grid gap-3.5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Display Name</dt>
                <dd className="mt-0.5 font-medium text-foreground">{profile?.name ?? "Verified Member"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Institutional Email</dt>
                <dd className="mt-0.5 truncate text-xs text-foreground">{profile?.email ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Department</dt>
                <dd className="mt-0.5 text-foreground">{profile?.department ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">On-chain Role</dt>
                <dd className="mt-1">{identity ? <RoleBadge role={identity.role} /> : "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Connected Wallet ({walletProviderName})</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  {address ? (
                    <AddressChip address={address} />
                  ) : (
                    <span className="text-muted-foreground">Not connected</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Network</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-medium text-foreground tc-tabular">
                  <span>
                    {chainId ? `Chain ID ${chainId}` : "Unknown"}{" "}
                    {isWrongNetwork ? "(Wrong network)" : "(Hardhat / Connected)"}
                  </span>
                  {isWrongNetwork && (
                    <Button size="xs" variant="outline" onClick={switchNetwork}>
                      Switch
                    </Button>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Access Token Window</dt>
                <dd className="mt-0.5">
                  {jwtExpiryIso ? (
                    <Countdown expiresAt={jwtExpiryIso} warningMinutes={2} />
                  ) : (
                    <span className="text-xs text-muted-foreground tc-tabular">Session active</span>
                  )}
                </dd>
              </div>
              {profile?.createdAt && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Registered On-chain</dt>
                  <dd className="mt-0.5 text-xs text-muted-foreground tc-tabular">
                    {formatDateTime(profile.createdAt)}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </section>

        <IdentityLifecycleDiagram currentStatus={identity?.status ?? "Active"} className="lg:col-span-7" />
      </div>

      {/* Designated Approver Authority */}
      <section className="tc-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="size-4 text-primary" aria-hidden="true" />
            <div>
              <h2 className="tc-section-title">Designated Approval Authority</h2>
              <p className="text-xs text-muted-foreground">
                Protected resources where your wallet acts as an on-chain Approver 1 or Approver 2.
              </p>
            </div>
          </div>
          <Link to="/approvals" className={cn(buttonVariants({ variant: "outline", size: "xs" }))}>
            Open Approvals Queue
            <ArrowRight className="size-3" aria-hidden="true" />
          </Link>
        </div>

        {governedResources.length === 0 ? (
          <EmptyState
            title="Standard Member Account"
            description="Your wallet has no designated approver assignments on Sensitive or Critical resources."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {governedResources.map((res) => (
              <div key={res.resourceId} className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">{decodeResourceName(res.resourceId)}</span>
                  <StatusPill status={res.sensitivityLevel} />
                </div>
                <AccessTierLadder
                  level={res.sensitivityLevel}
                  approver1={res.approver1}
                  approver2={res.approver2}
                  compact
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active SIWE Sessions */}
      <section className="tc-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" aria-hidden="true" />
            <div>
              <h2 className="tc-section-title">Active SIWE Sessions</h2>
              <p className="text-xs text-muted-foreground">
                Signed-in token families bound to your wallet. Revoke any unrecognized browser session immediately.
              </p>
            </div>
          </div>

          {otherSessionIds.length > 0 && (
            <Button
              size="xs"
              variant="destructive"
              onClick={() => setRevokeOthersOpen(true)}
              disabled={revokeOtherSessions.isPending}
            >
              Revoke all other sessions ({otherSessionIds.length})
            </Button>
          )}
        </div>

        {sessionsQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : sessionsQuery.error ? (
          <ErrorState message={errMsg(sessionsQuery.error)} onRetry={() => sessionsQuery.refetch()} />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={<Laptop className="size-5" />}
            title="No active session records"
            description="Only active SIWE refresh token families are listed here."
          />
        ) : (
          <ul className="space-y-2.5">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Laptop className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    <span className="font-medium text-foreground">{session.device}</span>
                    {session.current && <StatusPill status="Active" label="Current session" />}
                  </div>
                  <p className="text-muted-foreground tc-tabular">
                    IP {session.ipHint} · Issued {formatDateTime(session.issuedAt)} · Expires{" "}
                    {formatDateTime(session.expiresAt)}
                  </p>
                </div>

                {!session.current && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setRevokeTargetId(session.id)}
                    disabled={revokeSession.isPending}
                  >
                    Revoke session
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Zero Trust Continuous Verification Log */}
      <section className="tc-card space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
          <div>
            <h2 className="tc-section-title">Zero Trust Continuous Verification Log</h2>
            <p className="text-xs text-muted-foreground">
              Recent on-chain identity status checks performed during this browser session.
            </p>
          </div>
        </div>

        {ztChecks.length === 0 ? (
          <EmptyState
            title="No verification checks logged yet"
            description="Background checks run automatically when loading protected routes or signing transactions."
          />
        ) : (
          <ul className="space-y-2">
            {ztChecks.slice(0, 6).map((chk) => (
              <li
                key={chk.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-background px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={chk.passed ? "Verified" : "Denied"} />
                  <span className="text-foreground">{chk.detail}</span>
                </div>
                <span className="font-mono text-muted-foreground tc-tabular">
                  {chk.latencyMs}ms · {chk.source} · {formatDateTime(new Date(chk.timestamp).toISOString())}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(revokeTargetId)}
        onOpenChange={(open) => !open && setRevokeTargetId(null)}
        title="Revoke SIWE session?"
        description="That browser or device will no longer be able to refresh its access token."
        confirmLabel="Revoke session"
        variant="destructive"
        isPending={revokeSession.isPending}
        onConfirm={() => revokeTargetId && revokeSession.mutate(revokeTargetId)}
      />

      <ConfirmDialog
        open={revokeOthersOpen}
        onOpenChange={setRevokeOthersOpen}
        title="Revoke all other SIWE sessions?"
        description={`Invalidates ${otherSessionIds.length} other browser/device session(s) while keeping your current session signed in.`}
        confirmLabel="Revoke all others"
        variant="destructive"
        isPending={revokeOtherSessions.isPending}
        onConfirm={() => revokeOtherSessions.mutate(otherSessionIds)}
      />
    </div>
  );
}
