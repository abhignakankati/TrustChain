import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAddress } from "ethers";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  FileBadge2,
  FileUp,
  Layers,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { attachCredentialClaims, uploadCredentialFile } from "@/api/credentials";
import { IS_DEMO_MODE } from "@/api/client";
import { syncChainIndex } from "@/api/users";
import type { CredentialClaim } from "@/api/schemas";
import { formatChainError, getCredentialContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, useIssuedCredentialsQuery } from "@/hooks/useQueries";
import { formatDate } from "@/lib/format";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import {
  CREDENTIAL_PRESETS,
  computeFileSha256Hex,
  formatFileSize,
  getIssuerCredentialState,
} from "../lib/credentialHelpers";
import { cn } from "@/lib/utils";

const MerkleTreeView = lazy(() =>
  import("@/components/shared/MerkleTreeView").then((m) => ({ default: m.MerkleTreeView }))
);

const DEMO_RECIPIENT = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc";

export function IssuerPage() {
  const qc = useQueryClient();
  const { isWrongNetwork } = useAuth();
  const issuedQuery = useIssuedCredentialsQuery(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [subject, setSubject] = useState("");
  const [credentialType, setCredentialType] = useState("");
  const [expires, setExpires] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [localSha256, setLocalSha256] = useState<string | null>(null);
  const [claims, setClaims] = useState<CredentialClaim[]>([]);
  const [formKey, setFormKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const issuedList = useMemo(() => issuedQuery.data ?? [], [issuedQuery.data]);
  const activeCount = useMemo(
    () => issuedList.filter((c) => getIssuerCredentialState(c) === "Active").length,
    [issuedList]
  );
  const expiringCount = useMemo(
    () => issuedList.filter((c) => getIssuerCredentialState(c) === "Expiring").length,
    [issuedList]
  );
  const revokedCount = useMemo(
    () => issuedList.filter((c) => getIssuerCredentialState(c) === "Revoked").length,
    [issuedList]
  );

  const validClaims = useMemo(
    () =>
      claims
        .map((c) => ({
          key: c.key.trim(),
          label: c.label.trim() || c.key.trim(),
          value: c.value.trim(),
        }))
        .filter((c) => c.key.length > 0 && c.value.length > 0),
    [claims]
  );

  const handleFileChange = async (picked: File | null) => {
    setFile(picked);
    setLocalSha256(null);
    setFormError(null);
    if (!picked) return;
    try {
      const digest = await computeFileSha256Hex(picked);
      setLocalSha256(digest);
    } catch {
      setLocalSha256(null);
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = CREDENTIAL_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCredentialType(preset.credentialType);
    setClaims(preset.defaultClaims.map((c) => ({ ...c })));
    setFormError(null);
  };

  const addClaimRow = () => {
    setClaims((prev) => [...prev, { key: `claim_${prev.length + 1}`, label: "", value: "" }]);
  };

  const updateClaimRow = (idx: number, field: "key" | "label" | "value", value: string) => {
    setClaims((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const removeClaimRow = (idx: number) => {
    setClaims((prev) => prev.filter((_, i) => i !== idx));
  };

  const goToStep = (next: 1 | 2 | 3) => {
    setFormError(null);
    if (next > 1) {
      if (!isAddress(subject.trim())) {
        setFormError("Enter a valid Ethereum wallet address for the recipient.");
        setWizardStep(1);
        return;
      }
      if (credentialType.trim().length < 2) {
        setFormError("Enter a credential type (e.g. Degree Certificate).");
        setWizardStep(1);
        return;
      }
    }
    if (next > 2 && !file) {
      setFormError("Attach a PDF, PNG, JPEG, or WebP document before continuing.");
      setWizardStep(2);
      return;
    }
    setWizardStep(next);
  };

  const issueMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a document file to issue.");
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      const uploaded = await uploadCredentialFile(file);
      const docHash = uploaded.documentHash.startsWith("0x")
        ? uploaded.documentHash
        : `0x${uploaded.documentHash}`;
      const expEpoch = expires ? Math.floor(new Date(expires).getTime() / 1000) : 0;

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setTxHash(`0xdemo${docHash.slice(2, 14)}`);
        setTxStage("done");
        return { uploaded, attachedClaims: validClaims.length };
      }

      setTxStage("wallet");
      const contract = await getCredentialContract(true);
      const tx = await contract.issueCredential(
        subject.trim(),
        docHash,
        credentialType.trim(),
        uploaded.ipfsHash,
        expEpoch
      );
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      const receipt = await tx.wait();
      await syncChainIndex().catch(() => {});

      let emittedCredId: string | null = null;
      if (receipt?.logs) {
        for (const log of receipt.logs) {
          try {
            const parsed = contract.interface.parseLog(log);
            if (parsed?.name === "CredentialIssued" && parsed.args?.credentialId) {
              emittedCredId = String(parsed.args.credentialId);
              break;
            }
          } catch {
            // Skip logs from other contracts
          }
        }
      }

      if (emittedCredId && validClaims.length > 0) {
        try {
          await attachCredentialClaims(emittedCredId, validClaims);
        } catch {
          toast.info(
            "Credential anchored on-chain. You can attach structured claims from Issued Registry once indexed."
          );
        }
      }

      setTxStage("done");
      return { uploaded, attachedClaims: validClaims.length };
    },
    onSuccess: () => {
      toast.success("Credential anchored on-chain");
      setSubject("");
      setCredentialType("");
      setExpires("");
      setFile(null);
      setLocalSha256(null);
      setClaims([]);
      setFormKey((k) => k + 1);
      if (fileInputRef.current) fileInputRef.current.value = "";
      qc.invalidateQueries({ queryKey: queryKeys.issuedCredentials });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const isWorking = txStage === "preparing" || txStage === "wallet" || txStage === "confirming";

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Issue Credentials"
        description="Upload verifiable documents to IPFS, bind selective-disclosure claims, and anchor credentials on-chain from your issuer wallet."
        breadcrumbs={[{ label: "Issuer Studio" }, { label: "Issue Credential" }]}
        isDemo={IS_DEMO_MODE}
        actions={
          <Link to="/issuer/registry" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <FileBadge2 className="size-4" aria-hidden="true" />
            Issued Registry ({issuedList.length})
          </Link>
        }
      />

      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Issued Credentials"
          value={issuedList.length}
          hint="Recorded by your issuer wallet"
          icon={<Award className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Active Valid"
          value={activeCount}
          hint="Currently verifiable"
          icon={<CheckCircle2 className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Expiring Within 14d"
          value={expiringCount}
          hint="Eligible for renewal"
          icon={<Layers className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
        <StatCard
          label="Revoked"
          value={revokedCount}
          hint="Permanently invalidated"
          icon={<FileBadge2 className="size-4" />}
          isDemo={IS_DEMO_MODE}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* 3-Step Issuance Wizard */}
        <section className="tc-card space-y-5 lg:col-span-7" aria-label="Credential Issuance Wizard">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
            <div>
              <h2 className="tc-section-title">Guided Issuance Studio</h2>
              <p className="text-xs text-muted-foreground">
                Step {wizardStep} of 3 — every document hash and issuance tx is signed non-custodially.
              </p>
            </div>
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Issuance steps">
              {[
                { num: 1 as const, label: "1. Recipient" },
                { num: 2 as const, label: "2. Document & Claims" },
                { num: 3 as const, label: "3. Sign & Issue" },
              ].map((s) => (
                <button
                  key={s.num}
                  type="button"
                  role="tab"
                  aria-selected={wizardStep === s.num}
                  disabled={isWorking}
                  onClick={() => goToStep(s.num)}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                    wizardStep === s.num
                      ? "border-primary bg-accent-bg text-accent-foreground"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 1: Recipient & Metadata */}
          {wizardStep === 1 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="issuer-subject" className="text-xs font-medium text-foreground">
                    Recipient Wallet Address
                  </label>
                  {IS_DEMO_MODE && (
                    <button
                      type="button"
                      onClick={() => setSubject(DEMO_RECIPIENT)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Use Alice demo wallet
                    </button>
                  )}
                </div>
                <input
                  id="issuer-subject"
                  className="tc-input font-mono"
                  placeholder="0x3c44..."
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setFormError(null);
                  }}
                  disabled={isWorking}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="issuer-type" className="text-xs font-medium text-foreground">
                  Credential Type
                </label>
                <input
                  id="issuer-type"
                  className="tc-input"
                  placeholder="B.Tech Computer Science Degree"
                  value={credentialType}
                  onChange={(e) => {
                    setCredentialType(e.target.value);
                    setFormError(null);
                  }}
                  disabled={isWorking}
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {CREDENTIAL_PRESETS.map((preset) => (
                    <Button
                      key={preset.id}
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => applyPreset(preset.id)}
                    >
                      Preset: {preset.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="issuer-expires" className="text-xs font-medium text-foreground">
                  Expiration Date (optional)
                </label>
                <input
                  id="issuer-expires"
                  type="date"
                  className="tc-input sm:max-w-xs"
                  value={expires}
                  onChange={(e) => setExpires(e.target.value)}
                  disabled={isWorking}
                />
              </div>

              {formError && (
                <div role="alert" className="tc-alert-error">
                  {formError}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <Button type="button" onClick={() => goToStep(2)}>
                  Next: Document &amp; Claims
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 2: Document & Claims */}
          {wizardStep === 2 && (
            <div className="space-y-5">
              <div className="space-y-2">
                <label htmlFor="issuer-file" className="text-xs font-medium text-foreground">
                  Credential Document (PDF, PNG, JPEG, WebP · max 10 MB)
                </label>
                <div className="rounded-xl border border-dashed border-border bg-secondary/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 items-center justify-center rounded-lg border border-border bg-card text-primary">
                        <FileUp className="size-4" aria-hidden="true" />
                      </div>
                      <div className="text-xs">
                        <p className="font-medium text-foreground">
                          {file ? file.name : "Choose a verifiable credential artifact"}
                        </p>
                        <p className="text-muted-foreground">
                          {file
                            ? `${formatFileSize(file.size)} · Local SHA-256 computed before upload`
                            : "Hashed locally first, then pinned to IPFS via Pinata"}
                        </p>
                      </div>
                    </div>
                    <input
                      id="issuer-file"
                      ref={fileInputRef}
                      key={formKey}
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                      disabled={isWorking}
                      className="max-w-xs text-xs text-muted-foreground file:mr-2 file:rounded-lg file:border file:border-border file:bg-card file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted"
                    />
                  </div>

                  {localSha256 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                      <span className="text-xs text-muted-foreground">Local SHA-256 Preview:</span>
                      <HashChip hash={localSha256} />
                    </div>
                  )}
                </div>
              </div>

              {/* Structured Claims Builder */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-foreground">
                      Selective Disclosure Claims (optional)
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Attached as a Merkle tree so holders can prove individual fields without exposing the rest.
                    </p>
                  </div>
                  <Button type="button" size="xs" variant="outline" onClick={addClaimRow}>
                    <Plus className="size-3" aria-hidden="true" />
                    Add claim
                  </Button>
                </div>

                {claims.length > 0 && (
                  <ul className="space-y-2">
                    {claims.map((row, idx) => (
                      <li key={`${idx}-${row.key}`} className="grid gap-2 sm:grid-cols-12">
                        <input
                          aria-label={`Claim ${idx + 1} key`}
                          placeholder="key (e.g. gpa)"
                          value={row.key}
                          onChange={(e) => updateClaimRow(idx, "key", e.target.value)}
                          className="tc-input font-mono text-xs sm:col-span-3"
                        />
                        <input
                          aria-label={`Claim ${idx + 1} label`}
                          placeholder="Label (e.g. CGPA)"
                          value={row.label}
                          onChange={(e) => updateClaimRow(idx, "label", e.target.value)}
                          className="tc-input text-xs sm:col-span-4"
                        />
                        <input
                          aria-label={`Claim ${idx + 1} value`}
                          placeholder="Value"
                          value={row.value}
                          onChange={(e) => updateClaimRow(idx, "value", e.target.value)}
                          className="tc-input text-xs sm:col-span-4"
                        />
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Remove claim ${idx + 1}`}
                          onClick={() => removeClaimRow(idx)}
                          className="sm:col-span-1"
                        >
                          <Trash2 className="size-3.5 text-muted-foreground" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}

                {validClaims.length > 0 && (
                  <Suspense fallback={<CardListSkeleton count={1} />}>
                    <MerkleTreeView claims={validClaims} readOnly />
                  </Suspense>
                )}
              </div>

              {formError && (
                <div role="alert" className="tc-alert-error">
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setWizardStep(1)}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back
                </Button>
                <Button type="button" onClick={() => goToStep(3)}>
                  Next: Review &amp; Sign
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Review & Sign */}
          {wizardStep === 3 && (
            <div className="space-y-4">
              <dl className="grid gap-3 rounded-xl border border-border bg-secondary/30 p-4 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Recipient Wallet</dt>
                  <dd className="mt-1">
                    <AddressChip address={subject.trim()} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Credential Type</dt>
                  <dd className="mt-1 font-semibold text-foreground">{credentialType.trim()}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Document</dt>
                  <dd className="mt-1 text-foreground">
                    {file ? `${file.name} (${formatFileSize(file.size)})` : "None"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Expiration</dt>
                  <dd className="mt-1 text-foreground">{expires || "Never expires"}</dd>
                </div>
                {localSha256 && (
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">SHA-256 Digest</dt>
                    <dd className="mt-1">
                      <HashChip hash={localSha256} />
                    </dd>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">Selective Disclosure Claims</dt>
                  <dd className="mt-1 text-foreground">
                    {validClaims.length > 0
                      ? `${validClaims.length} structured claim(s) prepared for Merkle tree anchoring`
                      : "Document-only issuance (no structured claims attached)"}
                  </dd>
                </div>
              </dl>

              {txStage !== "idle" && <TransactionStepper stage={txStage} txHash={txHash} error={txError} />}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button type="button" variant="outline" disabled={isWorking} onClick={() => setWizardStep(2)}>
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back
                </Button>

                <Button
                  type="button"
                  disabled={isWorking || isWrongNetwork || !file}
                  onClick={() => issueMutation.mutate()}
                >
                  <Upload className="size-4" aria-hidden="true" />
                  {isWorking ? "Issuing credential…" : "Upload to IPFS & Sign On-chain"}
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Recent Issued Summary */}
        <section className="tc-card space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="tc-section-title">Recently Issued</h2>
              <p className="text-xs text-muted-foreground">Latest credentials anchored from your wallet.</p>
            </div>
            <Link to="/issuer/registry" className={cn(buttonVariants({ variant: "outline", size: "xs" }))}>
              Open Registry
            </Link>
          </div>

          {issuedQuery.isLoading ? (
            <CardListSkeleton count={3} />
          ) : issuedQuery.error ? (
            <ErrorState message={errMsg(issuedQuery.error)} onRetry={() => issuedQuery.refetch()} />
          ) : issuedList.length === 0 ? (
            <EmptyState
              icon={<Award className="size-5" />}
              title="No credentials issued yet"
              description="Complete the 3-step studio on the left to issue your first verifiable credential."
            />
          ) : (
            <ul className="space-y-2.5">
              {issuedList.slice(0, 5).map((cred) => {
                const state = getIssuerCredentialState(cred);
                return (
                  <li
                    key={cred.credentialId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-semibold text-foreground">{cred.credentialType}</p>
                      <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                        <AddressChip address={cred.subject} />
                        <span className="tc-tabular">· {formatDate(cred.issuedAt)}</span>
                      </div>
                    </div>
                    <StatusPill status={state} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
