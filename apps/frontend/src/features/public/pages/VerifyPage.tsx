import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, FileCheck2, ShieldAlert, Unlock } from "lucide-react";
import { verifyDelegationToken } from "@/api/delegation";
import { formatDate } from "@/lib/format";
import { errMsg } from "@/hooks/useIdentity";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { Countdown } from "@/components/shared/CountdownRing";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { DocumentIntegrityChecker } from "@/components/shared/DocumentIntegrityChecker";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Public page: no wallet or account needed. Always reflects live on-chain status. */
export function VerifyPage() {
  const { token = "" } = useParams();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["verify", token],
    queryFn: () => verifyDelegationToken(token),
    enabled: Boolean(token),
    retry: false,
  });

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Credential Verification"
        description="Live verification against CredentialContract on-chain state. No wallet or account required."
        breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Verify Credential" }]}
        actions={
          <Link to="/check" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <FileCheck2 className="size-4" aria-hidden="true" />
            Standalone File Checker
          </Link>
        }
      />

      <div className="mx-auto max-w-3xl space-y-6">
        {isLoading && <CardListSkeleton count={2} />}

        {error && (
          <ErrorState
            title="Verification service unreachable"
            message={errMsg(error)}
            onRetry={() => refetch()}
          />
        )}

        {data && (
          <>
            <section
              role="status"
              className={cn(
                "tc-card space-y-5 border-2",
                data.valid
                  ? "border-success-border bg-success-bg/40"
                  : "border-danger-border bg-danger-bg/40"
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  {data.valid ? (
                    <CheckCircle2 className="mt-0.5 size-7 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="mt-0.5 size-7 shrink-0 text-danger" aria-hidden="true" />
                  )}
                  <div className="space-y-1">
                    <h2
                      className={cn(
                        "text-xl font-semibold tracking-tight",
                        data.valid ? "text-success-foreground" : "text-danger-foreground"
                      )}
                    >
                      {data.valid ? "Valid credential" : "Not valid"}
                    </h2>
                    <p className="text-sm text-foreground">
                      {data.error ??
                        (data.valid
                          ? "Confirmed active and unrevoked on CredentialContract."
                          : "Credential could not be verified on-chain.")}
                    </p>
                  </div>
                </div>
                <StatusPill status={data.valid ? "Verified" : "Revoked"} label={data.valid ? "Valid" : "Not valid"} />
              </div>

              {(data.credentialType || data.issuer || data.subject) && (
                <dl className="grid gap-3 border-t border-border/70 pt-4 text-sm sm:grid-cols-2">
                  {data.credentialType && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Credential Type</dt>
                      <dd className="mt-0.5 font-medium text-foreground">{data.credentialType}</dd>
                    </div>
                  )}
                  {data.issuedAt && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Issued</dt>
                      <dd className="mt-0.5 text-foreground tc-tabular">{formatDate(data.issuedAt)}</dd>
                    </div>
                  )}
                  {data.issuer && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Issuer Wallet</dt>
                      <dd className="mt-1">
                        <AddressChip address={data.issuer} />
                      </dd>
                    </div>
                  )}
                  {data.subject && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Holder Wallet</dt>
                      <dd className="mt-1">
                        <AddressChip address={data.subject} />
                      </dd>
                    </div>
                  )}
                  {data.expiresAt !== undefined && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Credential Expiry</dt>
                      <dd className="mt-1">
                        <Countdown expiresAt={data.expiresAt ?? null} />
                      </dd>
                    </div>
                  )}
                  {data.documentHash && (
                    <div>
                      <dt className="text-xs text-muted-foreground">On-chain Document Hash</dt>
                      <dd className="mt-1">
                        <HashChip hash={data.documentHash} />
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </section>

            {data.disclosedClaims && data.disclosedClaims.length > 0 && (
              <section className="tc-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Unlock className="size-4 text-primary" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-foreground">Selective Disclosure Claims</h3>
                  </div>
                  {data.merkleRoot && <HashChip hash={data.merkleRoot} label="Root" />}
                </div>
                <p className="text-xs text-muted-foreground">
                  Only the claims explicitly authorized by the holder are visible below.
                </p>
                <dl className="grid gap-2.5 sm:grid-cols-2">
                  {data.disclosedClaims.map((claim) => (
                    <div key={claim.key} className="rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5">
                      <dt className="text-[11px] font-medium text-muted-foreground">{claim.label}</dt>
                      <dd className="mt-0.5 text-sm font-medium text-foreground">{claim.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {data.valid && data.documentHash && (
              <section className="tc-card space-y-3">
                <h3 className="text-sm font-semibold text-foreground">Verify Document File Integrity</h3>
                <p className="text-xs text-muted-foreground">
                  Drop the PDF or image copy you received to verify its SHA-256 hash matches the on-chain proof.
                </p>
                <DocumentIntegrityChecker expectedHash={data.documentHash} readOnlyExpected />
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
