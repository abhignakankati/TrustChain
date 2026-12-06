import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink, FileBadge2, QrCode, RotateCw, Search } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useMyCredentialsQuery } from "@/hooks/useQueries";
import { errMsg } from "@/hooks/useIdentity";
import { IS_DEMO_MODE } from "@/api/client";
import { formatDate } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { ExpiryRing } from "@/components/shared/CountdownRing";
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

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const list = mine.data ?? [];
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
        description="Inspect your verifiable credentials, flip cards for cryptographic details, and configure selective disclosure links."
        breadcrumbs={[{ label: "Member Workspace", to: "/dashboard" }, { label: "Credentials" }]}
        isDemo={IS_DEMO_MODE}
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
            <TabsTrigger value="Active">Active</TabsTrigger>
            <TabsTrigger value="Expiring">Expiring</TabsTrigger>
            <TabsTrigger value="Revoked">Revoked</TabsTrigger>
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

            return (
              <article
                key={cred.credentialId}
                className={cn(
                  "tc-card relative flex min-h-[250px] flex-col justify-between gap-4 transition-all duration-200",
                  isRevoked && "border-danger-border/70 bg-danger-bg/15",
                  !reducedMotion && isFlipped && "ring-1 ring-primary/40"
                )}
              >
                {!isFlipped ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-foreground">{cred.credentialType}</h2>
                        </div>
                        <p className="text-xs text-muted-foreground tc-tabular">
                          Issued {formatDate(cred.issuedAt)}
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

                      <Link
                        to={`/credentials/${encodeURIComponent(cred.credentialId)}`}
                        className={cn(buttonVariants({ size: "sm" }), "min-h-10 sm:min-h-8")}
                      >
                        <QrCode className="size-3.5" aria-hidden="true" />
                        Share &amp; Claims
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Link>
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
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
