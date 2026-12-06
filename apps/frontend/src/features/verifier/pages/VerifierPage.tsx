import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCheck2,
  History,
  Link2,
  ListChecks,
  ShieldAlert,
  Unlock,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { verifyDelegationToken } from "@/api/delegation";
import { IS_DEMO_MODE } from "@/api/client";
import type { DelegationVerifyResponse } from "@/api/schemas";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, useVerificationHistoryQuery } from "@/hooks/useQueries";
import { formatDate } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { Countdown } from "@/components/shared/CountdownRing";
import { DocumentIntegrityChecker } from "@/components/shared/DocumentIntegrityChecker";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { cn } from "@/lib/utils";

const MerkleTreeView = lazy(() =>
  import("@/components/shared/MerkleTreeView").then((m) => ({ default: m.MerkleTreeView }))
);

function extractToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("/verify/")) {
    return trimmed.split("/verify/").pop()?.split(/[?#]/)[0] ?? "";
  }
  return trimmed;
}

interface BatchResult {
  token: string;
  valid: boolean;
  credentialType?: string;
  error?: string;
}

export function VerifierPage() {
  const qc = useQueryClient();
  const historyQuery = useVerificationHistoryQuery(true);

  const [tokenInput, setTokenInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [result, setResult] = useState<DelegationVerifyResponse | null>(null);

  const [batchText, setBatchText] = useState("");
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);

  const history = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const passedCount = useMemo(() => history.filter((h) => h.valid).length, [history]);
  const failedCount = useMemo(() => history.filter((h) => !h.valid).length, [history]);

  const verifySingle = useMutation({
    mutationFn: async (raw: string) => {
      const token = extractToken(raw);
      if (!token) throw new Error("Could not extract a verification token from that input.");
      const data = await verifyDelegationToken(token);
      return { token, data };
    },
    onSuccess: ({ token, data }) => {
      setActiveToken(token);
      setResult(data);
      qc.invalidateQueries({ queryKey: queryKeys.verificationHistory });
      if (data.valid) {
        toast.success(`Verified ${data.credentialType ?? "credential"} on-chain`);
      } else {
        toast.error(data.error ?? "Credential check returned invalid");
      }
    },
    onError: (err) => {
      const msg = errMsg(err);
      setFormError(msg);
      toast.error(msg);
    },
  });

  const verifyBatch = useMutation({
    mutationFn: async (rawLines: string) => {
      const tokens = rawLines
        .split(/\r?\n/)
        .map(extractToken)
        .filter(Boolean)
        .slice(0, 10);
      if (tokens.length === 0) {
        throw new Error("Paste at least one share link or verification token (one per line).");
      }
      const settled = await Promise.all(
        tokens.map(async (token) => {
          try {
            const res = await verifyDelegationToken(token);
            return {
              token,
              valid: res.valid,
              credentialType: res.credentialType,
              error: res.error,
            } satisfies BatchResult;
          } catch (err) {
            return {
              token,
              valid: false,
              error: errMsg(err),
            } satisfies BatchResult;
          }
        })
      );
      return settled;
    },
    onSuccess: (rows) => {
      setBatchResults(rows);
      qc.invalidateQueries({ queryKey: queryKeys.verificationHistory });
      toast.success(`Completed batch audit across ${rows.length} link(s)`);
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!tokenInput.trim()) {
      setFormError("Paste a verification link or delegation token.");
      return;
    }
    verifySingle.mutate(tokenInput);
  };

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Verifier Desk"
        description="Inspect shared credential links, audit selective-disclosure Merkle proofs, and check document integrity against on-chain state."
        breadcrumbs={[{ label: "Verifier Desk" }, { label: "Verify Credential" }]}
        isDemo={IS_DEMO_MODE}
        actions={
          <Link to="/verifier/history" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <History className="size-4" aria-hidden="true" />
            Verification History ({history.length})
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Verifications Logged"
          value={history.length}
          hint="Recorded audit checks"
          icon={<Eye className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Valid Credentials"
          value={passedCount}
          hint="Confirmed active on-chain"
          icon={<CheckCircle2 className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Rejected / Revoked"
          value={failedCount}
          hint="Expired, tampered, or revoked"
          icon={<XCircle className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
      </div>

      <Tabs defaultValue="single" className="space-y-5">
        <TabsList>
          <TabsTrigger value="single">Single Link Inspector</TabsTrigger>
          <TabsTrigger value="batch">Batch Audit (up to 10)</TabsTrigger>
        </TabsList>

        <TabsContent value="single" className="space-y-6">
          <form onSubmit={handleSubmit} className="tc-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Eye className="size-4 text-primary" aria-hidden="true" />
                <span>Inspect a verification link or token</span>
              </div>
              {IS_DEMO_MODE && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground">Demo tokens:</span>
                  {[
                    { token: "demo-valid-token", label: "Valid link" },
                    { token: "demo-revoked-token", label: "Revoked link" },
                    { token: "demo-expired-token", label: "Expired link" },
                  ].map((sample) => (
                    <Button
                      key={sample.token}
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        setTokenInput(sample.token);
                        setFormError(null);
                        verifySingle.mutate(sample.token);
                      }}
                    >
                      {sample.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex-1 space-y-1">
                <label htmlFor="verifier-token-input" className="sr-only">
                  Share link or verification token
                </label>
                <Input
                  id="verifier-token-input"
                  value={tokenInput}
                  onChange={(e) => {
                    setTokenInput(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="https://…/verify/<token> or raw delegation token"
                  className="font-mono"
                />
              </div>
              <Button type="submit" disabled={verifySingle.isPending}>
                <Link2 className="size-4" aria-hidden="true" />
                {verifySingle.isPending ? "Checking on-chain…" : "Verify credential"}
              </Button>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-danger-foreground">
                {formError}
              </p>
            )}
          </form>

          {verifySingle.isPending && <CardListSkeleton count={2} />}

          {result && !verifySingle.isPending && (
            <div className="space-y-6">
              <section
                className={cn(
                  "tc-card space-y-5 border-2",
                  result.valid ? "border-success-border" : "border-danger-border"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-xl border",
                        result.valid
                          ? "border-success-border bg-success-bg text-success-foreground"
                          : "border-danger-border bg-danger-bg text-danger-foreground"
                      )}
                    >
                      {result.valid ? (
                        <CheckCircle2 className="size-5" aria-hidden="true" />
                      ) : (
                        <ShieldAlert className="size-5" aria-hidden="true" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-foreground">
                          {result.valid ? "Valid credential" : "Not valid"}
                        </h2>
                        <StatusPill status={result.valid ? "Verified" : "Denied"} />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {result.valid
                          ? result.credentialType ?? "Verified credential"
                          : result.error ?? "This link has expired, been revoked, or cannot be verified."}
                      </p>
                    </div>
                  </div>

                  {activeToken && (
                    <Link
                      to={`/verify/${encodeURIComponent(activeToken)}`}
                      className={cn(buttonVariants({ variant: "outline", size: "xs" }))}
                    >
                      Open standalone view
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </Link>
                  )}
                </div>

                {result.valid && (
                  <dl className="grid gap-4 border-t border-border/70 pt-4 text-sm sm:grid-cols-2">
                    {result.issuer && (
                      <div>
                        <dt className="text-xs text-muted-foreground">Issuer</dt>
                        <dd className="mt-1">
                          <AddressChip address={result.issuer} />
                        </dd>
                      </div>
                    )}
                    {result.subject && (
                      <div>
                        <dt className="text-xs text-muted-foreground">Subject Holder</dt>
                        <dd className="mt-1">
                          <AddressChip address={result.subject} />
                        </dd>
                      </div>
                    )}
                    {result.issuedAt && (
                      <div>
                        <dt className="text-xs text-muted-foreground">Issued Date</dt>
                        <dd className="mt-0.5 text-foreground tc-tabular">{formatDate(result.issuedAt)}</dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-xs text-muted-foreground">Expiry Window</dt>
                      <dd className="mt-0.5">
                        <Countdown expiresAt={result.expiresAt ?? null} />
                      </dd>
                    </div>
                    {result.documentHash && (
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">On-chain Document SHA-256</dt>
                        <dd className="mt-1">
                          <HashChip hash={result.documentHash} />
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </section>

              {result.valid && result.disclosedClaims && result.disclosedClaims.length > 0 && (
                <section className="tc-card space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Unlock className="size-4 text-primary" aria-hidden="true" />
                      <div>
                        <h3 className="tc-section-title">Selective Disclosure Claims</h3>
                        <p className="text-xs text-muted-foreground">
                          Only claims explicitly disclosed by the holder are visible below.
                        </p>
                      </div>
                    </div>
                    {result.merkleRoot && <HashChip hash={result.merkleRoot} label="Root" />}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {result.disclosedClaims.map((claim) => (
                      <div key={claim.key} className="rounded-lg border border-border bg-secondary/40 p-3">
                        <p className="text-[11px] text-muted-foreground">{claim.label}</p>
                        <p className="mt-0.5 text-sm font-medium text-foreground">{claim.value}</p>
                      </div>
                    ))}
                  </div>

                  <Suspense fallback={<CardListSkeleton count={1} />}>
                    <MerkleTreeView
                      claims={result.disclosedClaims}
                      merkleRoot={result.merkleRoot}
                      initialDisclosed={result.disclosedClaims.map((c) => c.key)}
                      readOnly
                    />
                  </Suspense>
                </section>
              )}

              {result.valid && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <FileCheck2 className="size-4 text-primary" aria-hidden="true" />
                    <span>Verify Physical / PDF Document Integrity</span>
                  </div>
                  <DocumentIntegrityChecker expectedHash={result.documentHash} />
                </section>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="batch" className="space-y-4">
          <div className="tc-card space-y-4">
            <div className="flex items-center gap-2">
              <ListChecks className="size-4 text-primary" aria-hidden="true" />
              <div>
                <h2 className="tc-section-title">Batch Verification</h2>
                <p className="text-xs text-muted-foreground">
                  Paste up to 10 share links or delegation tokens (one per line) to verify simultaneously.
                </p>
              </div>
            </div>

            <textarea
              rows={5}
              aria-label="Batch verification links or tokens"
              value={batchText}
              onChange={(e) => setBatchText(e.target.value)}
              placeholder={"demo-valid-token\ndemo-revoked-token\ndemo-expired-token"}
              className="tc-input min-h-[120px] font-mono text-xs"
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                disabled={verifyBatch.isPending}
                onClick={() => verifyBatch.mutate(batchText)}
              >
                {verifyBatch.isPending ? "Verifying batch…" : "Run batch verification"}
              </Button>
              {IS_DEMO_MODE && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setBatchText("demo-valid-token\ndemo-revoked-token\ndemo-expired-token")}
                >
                  Load demo batch
                </Button>
              )}
            </div>

            {batchResults.length > 0 && (
              <ul className="space-y-2 border-t border-border/70 pt-4">
                {batchResults.map((row) => (
                  <li
                    key={row.token}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono font-medium text-foreground">{row.token}</p>
                      <p className="text-muted-foreground">
                        {row.valid ? row.credentialType ?? "Valid credential" : row.error ?? "Invalid token"}
                      </p>
                    </div>
                    <StatusPill status={row.valid ? "Verified" : "Denied"} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
