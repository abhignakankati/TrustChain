import { lazy, Suspense, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban, CheckCircle2, ExternalLink, Link2, QrCode, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { grantDelegation, revokeDelegation, revokeDelegationById } from "@/api/delegation";
import { IS_DEMO_MODE } from "@/api/client";
import { queryKeys, useCredentialDetailQuery, useMyDelegationsQuery } from "@/hooks/useQueries";
import { errMsg } from "@/hooks/useIdentity";
import { formatDate, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { Countdown, ExpiryRing } from "@/components/shared/CountdownRing";
import { QRCodeCard } from "@/components/shared/QRCodeCard";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { getCredentialState } from "../lib/credentialStatus";

const MerkleTreeView = lazy(() =>
  import("@/components/shared/MerkleTreeView").then((m) => ({ default: m.MerkleTreeView }))
);

export function CredentialDetailPage() {
  const { id = "" } = useParams();
  const decodedId = decodeURIComponent(id);
  const qc = useQueryClient();

  const detail = useCredentialDetailQuery(decodedId, true);
  const delegations = useMyDelegationsQuery(decodedId, true);

  const [hours, setHours] = useState(48);
  const [disclosedClaimKeys, setDisclosedClaimKeys] = useState<string[] | undefined>(undefined);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [revokeAllOpen, setRevokeAllOpen] = useState(false);

  const cred = detail.data;
  const effectiveDisclosedKeys =
    disclosedClaimKeys ?? (cred?.claims ? cred.claims.slice(0, 2).map((c) => c.key) : undefined);

  const createLink = useMutation({
    mutationFn: async () => {
      const res = await grantDelegation(decodedId, hours, effectiveDisclosedKeys);
      return `${window.location.origin}/verify/${res.token}`;
    },
    onSuccess: (url) => {
      setShareUrl(url);
      setShareModalOpen(true);
      toast.success("Verification link created");
      qc.invalidateQueries({ queryKey: queryKeys.myDelegations(decodedId) });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeOne = useMutation({
    mutationFn: (grantId: string) => revokeDelegationById(grantId),
    onSuccess: () => {
      setRevokeTargetId(null);
      toast.success("Share link revoked");
      qc.invalidateQueries({ queryKey: queryKeys.myDelegations(decodedId) });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const revokeAll = useMutation({
    mutationFn: () => revokeDelegation(decodedId),
    onSuccess: () => {
      setRevokeAllOpen(false);
      toast.success("All share links for this credential revoked");
      qc.invalidateQueries({ queryKey: queryKeys.myDelegations(decodedId) });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const state = cred ? getCredentialState(cred) : "Active";
  const activeLinks = (delegations.data ?? []).filter((d) => !d.revoked && new Date(d.expiresAt) > new Date());

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title={cred?.credentialType ?? "Credential Detail"}
        description="Review cryptographic proofs, select claims to disclose, and manage time-limited verification links."
        breadcrumbs={[
          { label: "Member Workspace", to: "/dashboard" },
          { label: "Credentials", to: "/credentials" },
          { label: cred?.credentialType ?? "Detail" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          cred && state !== "Revoked" && state !== "Expired" ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Share link duration"
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                className="h-9 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
              >
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
                <option value={168}>7 days</option>
                <option value={720}>30 days</option>
              </select>
              <Button size="sm" onClick={() => createLink.mutate()} disabled={createLink.isPending}>
                <QrCode className="size-4" aria-hidden="true" />
                {createLink.isPending ? "Creating…" : "Create Share Link"}
              </Button>
            </div>
          ) : null
        }
      />

      {detail.isLoading ? (
        <CardListSkeleton count={3} />
      ) : detail.error || !cred ? (
        <ErrorState
          title="Could not load credential"
          message={errMsg(detail.error)}
          onRetry={() => detail.refetch()}
        />
      ) : (
        <>
          {/* Summary & Timeline */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="tc-card space-y-4 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-foreground">On-chain Credential Metadata</h2>
                </div>
                <StatusPill status={state} />
              </div>

              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Credential ID</dt>
                  <dd className="mt-1">
                    <HashChip hash={cred.credentialId} />
                  </dd>
                </div>
                {cred.documentHash && (
                  <div>
                    <dt className="text-xs text-muted-foreground">Document SHA-256</dt>
                    <dd className="mt-1">
                      <HashChip hash={cred.documentHash} />
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted-foreground">Issuer</dt>
                  <dd className="mt-1">
                    <AddressChip address={cred.issuer} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Holder</dt>
                  <dd className="mt-1">
                    <AddressChip address={cred.subject} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Issued Date</dt>
                  <dd className="mt-0.5 text-foreground tc-tabular">{formatDateTime(cred.issuedAt)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Off-chain Document</dt>
                  <dd className="mt-0.5 flex items-center gap-3">
                    <a
                      href={`https://gateway.pinata.cloud/ipfs/${cred.ipfsHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      View on IPFS
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                    {cred.documentHash && (
                      <Link
                        to={`/check?hash=${encodeURIComponent(cred.documentHash)}`}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Check file locally →
                      </Link>
                    )}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="tc-card flex flex-col justify-between gap-4 lg:col-span-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-foreground">Validity &amp; Timeline</h2>
                <p className="text-xs text-muted-foreground">Expires {formatDate(cred.expiresAt)}</p>
              </div>
              <ExpiryRing issuedAt={cred.issuedAt} expiresAt={cred.expiresAt} size={64} label="Remaining" />
              <ol className="space-y-2 border-t border-border/70 pt-3 text-xs">
                <li className="flex items-center gap-2 text-foreground">
                  <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
                  <span>Issued on-chain ({formatDate(cred.issuedAt)})</span>
                </li>
                <li className="flex items-center gap-2 text-muted-foreground">
                  {state === "Revoked" ? (
                    <Ban className="size-3.5 text-danger" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
                  )}
                  <span>Status: {state}</span>
                </li>
              </ol>
            </section>
          </div>

          {/* Selective Disclosure Merkle Builder */}
          <section className="tc-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="tc-section-title">Selective Disclosure Builder (Merkle Tree)</h2>
                <p className="text-xs text-muted-foreground">
                  Toggle individual credential claims on or off to preview the minimal proof a verifier receives.
                </p>
              </div>
              {cred.merkleRoot && <HashChip hash={cred.merkleRoot} label="Root" />}
            </div>

            {cred.claims && cred.claims.length > 0 ? (
              <Suspense fallback={<CardListSkeleton count={1} />}>
                <MerkleTreeView
                  claims={cred.claims}
                  merkleRoot={cred.merkleRoot}
                  initialDisclosed={effectiveDisclosedKeys}
                  onDisclosedChange={setDisclosedClaimKeys}
                />
              </Suspense>
            ) : (
              <EmptyState
                title="No structured claims attached"
                description="This credential was issued as a raw document hash without individual claim leaves."
              />
            )}
          </section>

          {/* Share Link Manager */}
          <section className="tc-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="tc-section-title">Delegation Link Manager</h2>
                <p className="text-xs text-muted-foreground">
                  Active time-limited share links ({activeLinks.length} active). Raw tokens are shown once at creation.
                </p>
              </div>
              {activeLinks.length > 0 && (
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() => setRevokeAllOpen(true)}
                  disabled={revokeAll.isPending}
                >
                  Revoke all active links
                </Button>
              )}
            </div>

            {delegations.isLoading ? (
              <CardListSkeleton count={2} />
            ) : delegations.error ? (
              <ErrorState message={errMsg(delegations.error)} onRetry={() => delegations.refetch()} />
            ) : (delegations.data?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Link2 className="size-5" />}
                title="No share links created yet"
                description="Click 'Create Share Link' above to generate a revocable verification URL and QR code."
              />
            ) : (
              <ul className="space-y-2.5">
                {delegations.data!.map((grant) => {
                  const expired = new Date(grant.expiresAt) <= new Date();
                  const statusLabel = grant.revoked ? "Revoked" : expired ? "Expired" : "Active";
                  return (
                    <li
                      key={grant.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-medium text-foreground">Grant #{grant.id.slice(-6)}</span>
                          <StatusPill status={statusLabel} />
                        </div>
                        <p className="text-muted-foreground tc-tabular">
                          Created {formatDateTime(grant.createdAt)} ·{" "}
                          <Countdown expiresAt={grant.expiresAt} />
                        </p>
                      </div>
                      {statusLabel === "Active" && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setRevokeTargetId(grant.id)}
                          disabled={revokeOne.isPending}
                        >
                          Revoke link
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <Dialog open={shareModalOpen} onOpenChange={setShareModalOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Shareable Verification Link</DialogTitle>
            <DialogDescription>
              Anyone with this link or QR code can verify live on-chain credential validity for the next {hours} hours.
            </DialogDescription>
          </DialogHeader>
          {shareUrl && <QRCodeCard value={shareUrl} subtitle="Scan to open /verify/:token" />}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(revokeTargetId)}
        onOpenChange={(open) => !open && setRevokeTargetId(null)}
        title="Revoke share link?"
        description="External verifiers holding this URL will immediately see Not valid."
        confirmLabel="Revoke link"
        variant="destructive"
        isPending={revokeOne.isPending}
        onConfirm={() => revokeTargetId && revokeOne.mutate(revokeTargetId)}
      />

      <ConfirmDialog
        open={revokeAllOpen}
        onOpenChange={setRevokeAllOpen}
        title="Revoke all active share links?"
        description="Every active verification link you created for this credential will be invalidated immediately."
        confirmLabel="Revoke all"
        variant="destructive"
        isPending={revokeAll.isPending}
        onConfirm={() => revokeAll.mutate()}
      />
    </div>
  );
}
