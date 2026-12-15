import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, FileBadge2, QrCode, RotateCw, Search, ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { grantDelegation } from "@/api/delegation";
import { useMyCredentialsQuery } from "@/hooks/useQueries";
import { errMsg } from "@/hooks/useIdentity";
import { IS_DEMO_MODE } from "@/api/client";
import { formatDate } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { ExpiryRing } from "@/components/shared/CountdownRing";
import { QRCodeCard } from "@/components/shared/QRCodeCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { getCredentialState, type ComputedCredentialState } from "../lib/credentialStatus";
import { cn } from "@/lib/utils";

export function CredentialsPage() {
  const reducedMotion = useReducedMotion();
  const mine = useMyCredentialsQuery(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"All" | ComputedCredentialState>("All");
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [quickShare, setQuickShare] = useState<{ title: string; url: string } | null>(null);

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const quickQrMutation = useMutation({
    mutationFn: async ({ credentialId, credentialType }: { credentialId: string; credentialType: string }) => {
      const res = await grantDelegation(credentialId, 48);
      return { title: credentialType, url: `${window.location.origin}/verify/${res.token}` };
    },
    onSuccess: (payload) => {
      setQuickShare(payload);
      toast.success("48-hour QR verification link created");
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const list = useMemo(() => mine.data ?? [], [mine.data]);

  const statusCounts = useMemo(() => {
    const counts = { Active: 0, Expiring: 0, Expired: 0, Revoked: 0 };
    for (const c of list) {
      counts[getCredentialState(c)] += 1;
    }
    return counts;
  }, [list]);

  const filtered = list.filter((c) => {
    const state = getCredentialState(c);
    if (filter !== "All" && state !== filter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.credentialType.toLowerCase().includes(q) ||
        c.issuer.toLowerCase().includes(q) ||
        c.credentialId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Credential Wallet"
        description="Inspect your verifiable credentials, flip cards for cryptographic details, and generate time-bounded QR verification links."
        breadcrumbs={[{ label: "Member Workspace", to: "/dashboard" }, { label: "Credentials" }]}
        isDemo={IS_DEMO_MODE}
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-success-border bg-success-bg px-2.5 py-1 font-medium text-success-foreground tc-tabular">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {statusCounts.Active} Active · {statusCounts.Expiring} Expiring
            </span>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by type or issuer…"
            aria-label="Filter credentials"
            className="pl-8"
          />
        </div>

        <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <TabsList>
            <TabsTrigger value="All">All ({list.length})</TabsTrigger>
            <TabsTrigger value="Active">Active ({statusCounts.Active})</TabsTrigger>
            <TabsTrigger value="Expiring">Expiring ({statusCounts.Expiring})</TabsTrigger>
            <TabsTrigger value="Revoked">Revoked ({statusCounts.Revoked})</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {mine.isLoading ? (
        <CardListSkeleton count={3} />
      ) : mine.error ? (
        <ErrorState title="Could not load credentials" message={errMsg(mine.error)} onRetry={() => mine.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileBadge2 className="size-5" />}
          title={list.length === 0 ? "No credentials in your wallet yet" : "No credentials match your filters"}
          description={
            list.length === 0
              ? "When an authorized issuer records a credential for your wallet on-chain, it will appear here."
              : "Clear your search query or switch the status tab."
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((cred) => {
            const state = getCredentialState(cred);
            const isFlipped = Boolean(flippedIds[cred.credentialId]);
            const isRevoked = state === "Revoked";
            const canShare = state !== "Revoked" && state !== "Expired";

            return (
              <motion.article
                key={cred.credentialId}
                layout={!reducedMotion}
                transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
                className={cn(
                  "tc-card relative flex min-h-[260px] flex-col justify-between gap-4 transition-colors duration-200",
                  isRevoked && "border-danger-border/70 bg-danger-bg/15",
                  !reducedMotion && isFlipped && "ring-1 ring-primary/40"
                )}
              >
                {!isFlipped ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <h2 className="text-base font-semibold text-foreground">{cred.credentialType}</h2>
                        <p className="text-xs text-muted-foreground tc-tabular">
                          Issued {formatDate(cred.issuedAt)} · {cred.claims?.length ?? 0} verifiable claims
                        </p>
                      </div>
                      <StatusPill status={state} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border/70 py-3">
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-muted-foreground">Issuer</p>
                        <AddressChip address={cred.issuer} />
                      </div>
                      <ExpiryRing issuedAt={cred.issuedAt} expiresAt={cred.expiresAt} size={50} label="Expiry" />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => toggleFlip(cred.credentialId)}
                        className="min-h-10 sm:min-h-8"
                      >
                        <RotateCw className="size-3.5" aria-hidden="true" />
                        Flip details
                      </Button>

                      <div className="flex flex-wrap items-center gap-2">
                        {canShare && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={quickQrMutation.isPending}
                            onClick={() => quickQrMutation.mutate(cred)}
                            className="min-h-10 sm:min-h-8"
                          >
                            <QrCode className="size-3.5" aria-hidden="true" />
                            Quick QR
                          </Button>
                        )}
                        <Link
                          to={`/credentials/${encodeURIComponent(cred.credentialId)}`}
                          className={cn(buttonVariants({ size: "sm" }), "min-h-10 sm:min-h-8")}
                        >
                          Share &amp; Claims
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                          Cryptographic Proof
                        </p>
                        <h2 className="text-sm font-semibold text-foreground">{cred.credentialType}</h2>
                      </div>
                      <StatusPill status={state} />
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Credential ID</span>
                        <HashChip hash={cred.credentialId} />
                      </div>
                      {cred.documentHash && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">SHA-256</span>
                          <HashChip hash={cred.documentHash} />
                        </div>
                      )}
                      {cred.merkleRoot && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Merkle Root</span>
                          <HashChip hash={cred.merkleRoot} />
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Off-chain IPFS</span>
                        <a
                          href={`https://gateway.pinata.cloud/ipfs/${cred.ipfsHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <span>{cred.ipfsHash.slice(0, 14)}…</span>
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => toggleFlip(cred.credentialId)}
                        className="min-h-10 sm:min-h-8"
                      >
                        <RotateCw className="size-3.5" aria-hidden="true" />
                        Front
                      </Button>

                      <Link
                        to={`/credentials/${encodeURIComponent(cred.credentialId)}`}
                        className={cn(buttonVariants({ size: "sm" }), "min-h-10 sm:min-h-8")}
                      >
                        Open Builder
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </>
                )}
              </motion.article>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(quickShare)} onOpenChange={(open) => !open && setQuickShare(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>{quickShare?.title ?? "Verification QR"}</DialogTitle>
            <DialogDescription>
              48-hour live verification link created. Manage or revoke active links inside Share &amp; Claims.
            </DialogDescription>
          </DialogHeader>
          {quickShare && <QRCodeCard value={quickShare.url} subtitle="Scan to open /verify/:token" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
