import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Clock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { errMsg, useIdentity } from "@/hooks/useIdentity";
import { useMyProfileQuery } from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/shared/PageHeader";
import { AddressChip } from "@/components/shared/AddressChip";
import { StatusPill } from "@/components/shared/StatusPill";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { IdentityLifecycleDiagram } from "@/components/shared/IdentityLifecycleDiagram";

export function PendingPage() {
  const navigate = useNavigate();
  const { address } = useAuth();
  const { data: identity } = useIdentity();
  const profile = useMyProfileQuery(true);

  useEffect(() => {
    if (identity && identity.status !== "Pending" && identity.status !== "None") {
      navigate("/", { replace: true });
    }
  }, [identity, navigate]);

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Pending Admin Approval"
        description="Your identity hash is registered on-chain. This screen updates automatically once an administrator activates your wallet."
        breadcrumbs={[{ label: "Onboarding" }, { label: "Pending Approval" }]}
      />

      <div className="mx-auto max-w-3xl space-y-6">
        <section className="tc-card flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <div className="relative flex size-14 shrink-0 items-center justify-center rounded-full border border-warning-border bg-warning-bg text-warning-foreground">
            <Clock className="size-6 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
          </div>
          <div className="flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h2 className="text-base font-semibold text-foreground">Waiting for administrator review</h2>
              <StatusPill status={identity?.status ?? "Pending"} />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Zero Trust policy keeps workspace endpoints locked until an admin signs{" "}
              <code className="font-mono">approveIdentity()</code> on <code className="font-mono">IdentityContract</code>.
            </p>
            {address && (
              <div className="pt-1">
                <AddressChip address={address} label="Wallet" />
              </div>
            )}
          </div>
        </section>

        <IdentityLifecycleDiagram currentStatus={identity?.status ?? "Pending"} />

        {profile.isLoading ? (
          <CardListSkeleton count={1} />
        ) : profile.error ? (
          <ErrorState
            title="Could not load off-chain profile"
            message={errMsg(profile.error)}
            onRetry={() => profile.refetch()}
          />
        ) : profile.data ? (
          <section className="tc-card space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Submitted Off-chain Details</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Full Name</dt>
                <dd className="mt-0.5 font-medium text-foreground">{profile.data.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-0.5 font-medium text-foreground">{profile.data.email}</dd>
              </div>
              {profile.data.department && (
                <div>
                  <dt className="text-xs text-muted-foreground">Department</dt>
                  <dd className="mt-0.5 text-foreground">{profile.data.department}</dd>
                </div>
              )}
              {profile.data.createdAt && (
                <div>
                  <dt className="text-xs text-muted-foreground">Submitted</dt>
                  <dd className="mt-0.5 text-foreground tc-tabular">{formatDateTime(profile.data.createdAt)}</dd>
                </div>
              )}
            </dl>
          </section>
        ) : null}
      </div>
    </div>
  );
}
