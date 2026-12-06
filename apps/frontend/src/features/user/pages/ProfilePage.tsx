import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Laptop, LogOut, ShieldCheck, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { revokeSessionByFamily } from "@/api/auth";
import { IS_DEMO_MODE } from "@/api/client";
import { useAuth } from "@/context/AuthContext";
import { errMsg, useIdentity } from "@/hooks/useIdentity";
import { queryKeys, useActiveSessionsQuery, useMyProfileQuery } from "@/hooks/useQueries";
import { useZeroTrustChecks } from "@/hooks/useZeroTrustChecks";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddressChip } from "@/components/shared/AddressChip";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { StatusPill } from "@/components/shared/StatusPill";
import { IdentityLifecycleDiagram } from "@/components/shared/IdentityLifecycleDiagram";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";

export function ProfilePage() {
  const qc = useQueryClient();
  const { address, chainId, isWrongNetwork, signOut } = useAuth();
  const { data: identity } = useIdentity();
  const profileQuery = useMyProfileQuery(true);
  const sessionsQuery = useActiveSessionsQuery(true);
  const ztChecks = useZeroTrustChecks();

  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);

  const revokeSession = useMutation({
    mutationFn: (familyId: string) => revokeSessionByFamily(familyId),
    onSuccess: () => {
      setRevokeTargetId(null);
      toast.success("SIWE session revoked");
      qc.invalidateQueries({ queryKey: queryKeys.sessions });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const profile = profileQuery.data;

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Profile & Security"
        description="Inspect your decentralized identity profile, active SIWE authentication sessions, and continuous Zero Trust checks."
        breadcrumbs={[
          { label: "Member Workspace", to: "/dashboard" },
          { label: "Profile & Security" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          <Button size="sm" variant="outline" onClick={() => signOut()}>
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </Button>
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
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Display Name</dt>
                <dd className="mt-0.5 font-medium text-foreground">{profile?.name ?? "Verified Member"}</dd>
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
                <dt className="text-xs text-muted-foreground">Connected Wallet</dt>
                <dd className="mt-1">
                  {address ? <AddressChip address={address} /> : <span className="text-muted-foreground">Not connected</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Network</dt>
                <dd className="mt-0.5 text-xs font-medium text-foreground tc-tabular">
                  {chainId ? `Chain ID ${chainId}` : "Unknown"}{" "}
                  {isWrongNetwork ? "(Wrong network)" : "(Hardhat / Connected)"}
                </dd>
              </div>
              {profile?.createdAt && (
                <div>
                  <dt className="text-xs text-muted-foreground">Registered</dt>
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
        </div>

        {sessionsQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : sessionsQuery.error ? (
          <ErrorState message={errMsg(sessionsQuery.error)} onRetry={() => sessionsQuery.refetch()} />
        ) : (sessionsQuery.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Laptop className="size-5" />}
            title="No active session records"
            description="Only active SIWE refresh token families are listed here."
          />
        ) : (
          <ul className="space-y-2.5">
            {sessionsQuery.data!.map((session) => (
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
    </div>
  );
}
