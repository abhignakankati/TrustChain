import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, ShieldAlert } from "lucide-react";
import { useIdentity } from "@/hooks/useIdentity";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { IdentityLifecycleDiagram } from "@/components/shared/IdentityLifecycleDiagram";

export function BlockedPage() {
  const navigate = useNavigate();
  const { address, signOut } = useAuth();
  const { data: identity } = useIdentity();

  useEffect(() => {
    if (identity && identity.status !== "Suspended" && identity.status !== "Revoked") {
      navigate("/", { replace: true });
    }
  }, [identity, navigate]);

  const status = identity?.status === "Revoked" ? "Revoked" : "Suspended";

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title={status === "Revoked" ? "Identity Permanently Revoked" : "Identity Temporarily Suspended"}
        description="Zero Trust access checks block protected routes whenever your on-chain identity is not Active."
        breadcrumbs={[{ label: "Account" }, { label: "Identity Status" }]}
      />

      <div className="mx-auto max-w-3xl space-y-6">
        <section className="tc-card space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-full border border-danger-border bg-danger-bg text-danger-foreground">
                <ShieldAlert className="size-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  {status === "Revoked" ? "Irreversible revocation recorded" : "Account suspended pending review"}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {status === "Revoked"
                    ? "Your wallet's on-chain identity has been permanently revoked by an administrator. Revocation cannot be undone; you must contact your organization's security team regarding a new wallet."
                    : "Your wallet's on-chain identity is currently suspended. Contact an administrator to review your account and call reactivateIdentity() on-chain."}
                </p>
              </div>
            </div>
            <StatusPill status={status} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            {address ? <AddressChip address={address} label="Wallet" /> : <span />}
            <Button variant="outline" size="sm" onClick={signOut}>
              <LogOut className="size-3.5" aria-hidden="true" />
              Sign out
            </Button>
          </div>
        </section>

        <IdentityLifecycleDiagram currentStatus={status} />
      </div>
    </div>
  );
}
