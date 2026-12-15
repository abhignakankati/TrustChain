import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { encodeBytes32String, isAddress, keccak256, toUtf8Bytes, ZeroAddress, ZeroHash } from "ethers";
import { AlertTriangle, Ban, CheckCircle2, KeyRound, Plus, ShieldAlert, Tag } from "lucide-react";
import { toast } from "sonner";
import { syncAccessState } from "@/api/access";
import { IS_DEMO_MODE } from "@/api/client";
import type { AccessRequest, Resource } from "@/api/schemas";
import { decodeResourceName, formatChainError, getAccessContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, useActiveGrantsQuery, useResourcesQuery } from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { AccessTierLadder } from "@/components/shared/AccessTierLadder";
import { ExpiryRing } from "@/components/shared/CountdownRing";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";

export function AdminAccessPage() {
  const qc = useQueryClient();
  const { address, isWrongNetwork } = useAuth();
  const resourcesQuery = useResourcesQuery(true);
  const grantsQuery = useActiveGrantsQuery(true);

  const [resName, setResName] = useState("");
  const [resLevel, setResLevel] = useState<0 | 1 | 2>(0);
  const [requiredRole, setRequiredRole] = useState("");
  const [attrKey, setAttrKey] = useState("");
  const [attrValue, setAttrValue] = useState("");
  const [approver1, setApprover1] = useState("");
  const [approver2, setApprover2] = useState("");
  const [resError, setResError] = useState<string | null>(null);

  const [attrWallet, setAttrWallet] = useState("");
  const [userAttrKey, setUserAttrKey] = useState("");
  const [userAttrVal, setUserAttrVal] = useState("");
  const [attrError, setAttrError] = useState<string | null>(null);

  const [revokeGrantTarget, setRevokeGrantTarget] = useState<AccessRequest | null>(null);
  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const resources = useMemo(() => resourcesQuery.data ?? [], [resourcesQuery.data]);
  const activeGrants = useMemo(() => grantsQuery.data ?? [], [grantsQuery.data]);

  const registerMutation = useMutation({
    mutationFn: async () => {
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setTxHash("0xdemoresource0123456789abcdef");
        setTxStage("done");
        return;
      }

      setTxStage("wallet");
      const c = await getAccessContract(true);
      const id = encodeBytes32String(resName.trim());
      const owner = address ?? ZeroAddress;
      const roleHash = requiredRole ? keccak256(toUtf8Bytes(requiredRole)) : ZeroHash;
      const keyHash = attrKey.trim() ? keccak256(toUtf8Bytes(attrKey.trim())) : ZeroHash;
      const valHash = attrKey.trim() && attrValue.trim() ? keccak256(toUtf8Bytes(attrValue.trim())) : ZeroHash;
      const a1 = resLevel === 0 ? ZeroAddress : approver1.trim();
      const a2 = resLevel === 2 ? approver2.trim() : ZeroAddress;

      const tx = await c.registerResource(id, owner, resLevel, roleHash, keyHash, valHash, a1, a2);
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await syncAccessState().catch(() => {});
      setTxStage("done");
    },
    onSuccess: () => {
      toast.success(`Registered "${resName.trim()}" on-chain`);
      setResName("");
      setRequiredRole("");
      setAttrKey("");
      setAttrValue("");
      setApprover1("");
      setApprover2("");
      qc.invalidateQueries({ queryKey: queryKeys.resources });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const syncMutation = useMutation({
    mutationFn: async (res: Resource) => {
      const c = await getAccessContract(true);
      const owner = address ?? ZeroAddress;
      const level = res.sensitivityLevel === "Critical" ? 2 : res.sensitivityLevel === "Sensitive" ? 1 : 0;
      const a1 = level === 0 ? ZeroAddress : res.approver1 || owner;
      const a2 = level === 2 ? res.approver2 || owner : ZeroAddress;
      const tx = await c.registerResource(
        res.resourceId,
        owner,
        level,
        res.requiredRole || ZeroHash,
        res.requiredAttributeKey || ZeroHash,
        res.requiredAttributeValue || ZeroHash,
        a1,
        a2
      );
      await tx.wait();
      await syncAccessState().catch(() => {});
    },
    onSuccess: () => {
      toast.success("Resource synced on-chain");
      qc.invalidateQueries({ queryKey: queryKeys.resources });
    },
    onError: (err) => toast.error(formatChainError(err) || errMsg(err)),
  });

  const setAttributeMutation = useMutation({
    mutationFn: async () => {
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 300));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 300));
        setTxHash("0xdemoabacattr0123456789abcdef");
        setTxStage("done");
        return;
      }

      setTxStage("wallet");
      const c = await getAccessContract(true);
      const tx = await c.setAttribute(
        attrWallet.trim(),
        keccak256(toUtf8Bytes(userAttrKey.trim())),
        keccak256(toUtf8Bytes(userAttrVal.trim()))
      );
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await syncAccessState().catch(() => {});
      setTxStage("done");
    },
    onSuccess: () => {
      toast.success(`ABAC attribute "${userAttrKey.trim()}" anchored on-chain`);
      setAttrWallet("");
      setUserAttrKey("");
      setUserAttrVal("");
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const revokeGrantMutation = useMutation({
    mutationFn: async (grant: AccessRequest) => {
      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        await new Promise((r) => setTimeout(r, 300));
        return grant;
      }
      const c = await getAccessContract(true);
      await (await c.revokeAccess(grant.resourceId, grant.requester)).wait();
      await syncAccessState({ resourceId: grant.resourceId, requester: grant.requester }).catch(() => {});
      return grant;
    },
    onSuccess: (grant) => {
      setRevokeGrantTarget(null);
      toast.success(`Revoked grant for ${decodeResourceName(grant.resourceId)}`);
      qc.invalidateQueries({ queryKey: queryKeys.activeGrants });
    },
    onError: (err) => toast.error(formatChainError(err) || errMsg(err)),
  });

  const handleRegisterResource = () => {
    setResError(null);
    const trimmed = resName.trim();
    if (!trimmed || new TextEncoder().encode(trimmed).length > 31) {
      return setResError("Enter a resource name (1–31 bytes, e.g. 'Finance Vault').");
    }
    if (resLevel >= 1 && !isAddress(approver1.trim())) {
      return setResError("Sensitive and Critical resources require a valid Approver 1 wallet address.");
    }
    if (resLevel === 2 && !isAddress(approver2.trim())) {
      return setResError("Critical resources require a valid Approver 2 wallet address.");
    }
    if (resLevel === 2 && approver1.trim().toLowerCase() === approver2.trim().toLowerCase()) {
      return setResError("Critical resources require two distinct approver addresses.");
    }
    registerMutation.mutate();
  };

  const handleSetAttribute = () => {
    setAttrError(null);
    if (!isAddress(attrWallet.trim())) {
      return setAttrError("Enter a valid user wallet address.");
    }
    if (!userAttrKey.trim() || !userAttrVal.trim()) {
      return setAttrError("Both attribute key and value are required.");
    }
    setAttributeMutation.mutate();
  };

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Resources & Access Controls"
        description="Register protected resources, configure RBAC/ABAC thresholds, and revoke active grants on-chain."
        breadcrumbs={[
          { label: "Admin Console", to: "/admin" },
          { label: "Access & Resources" },
        ]}
        isDemo={IS_DEMO_MODE}
      />

      {txStage !== "idle" && <TransactionStepper stage={txStage} txHash={txHash} error={txError} />}

      {/* Admin Forms: Register Resource & Assign ABAC */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="tc-card space-y-4 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Plus className="size-4 text-primary" aria-hidden="true" />
            <div>
              <h2 className="tc-section-title">Register Protected Resource</h2>
              <p className="text-xs text-muted-foreground">
                Creates an on-chain resource policy in AccessControlContract.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="res-name" className="text-xs font-medium text-foreground">
                Resource Name (1–31 bytes)
              </label>
              <input
                id="res-name"
                className="tc-input"
                placeholder="Finance Vault"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-tier" className="text-xs font-medium text-foreground">
                Sensitivity Tier
              </label>
              <select
                id="res-tier"
                value={resLevel}
                onChange={(e) => setResLevel(Number(e.target.value) as 0 | 1 | 2)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
              >
                <option value={0}>Normal (Auto-grant)</option>
                <option value={1}>Sensitive (1 approver)</option>
                <option value={2}>Critical (2 distinct approvers)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="res-role" className="text-xs font-medium text-foreground">
                Required Role (optional)
              </label>
              <input
                id="res-role"
                className="tc-input font-mono text-xs"
                placeholder="USER_ROLE or ISSUER_ROLE"
                value={requiredRole}
                onChange={(e) => setRequiredRole(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="res-attr-key" className="text-xs font-medium text-foreground">
                  ABAC Key
                </label>
                <input
                  id="res-attr-key"
                  className="tc-input text-xs"
                  placeholder="clearance"
                  value={attrKey}
                  onChange={(e) => setAttrKey(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="res-attr-val" className="text-xs font-medium text-foreground">
                  ABAC Value
                </label>
                <input
                  id="res-attr-val"
                  className="tc-input text-xs"
                  placeholder="level-2"
                  value={attrValue}
                  onChange={(e) => setAttrValue(e.target.value)}
                />
              </div>
            </div>

            {resLevel >= 1 && (
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="res-a1" className="text-xs font-medium text-foreground">
                  Approver 1 Wallet
                </label>
                <input
                  id="res-a1"
                  className="tc-input font-mono text-xs"
                  placeholder="0x7099..."
                  value={approver1}
                  onChange={(e) => setApprover1(e.target.value)}
                />
              </div>
            )}

            {resLevel === 2 && (
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="res-a2" className="text-xs font-medium text-foreground">
                  Approver 2 Wallet (must differ from Approver 1)
                </label>
                <input
                  id="res-a2"
                  className="tc-input font-mono text-xs"
                  placeholder="0xf39f..."
                  value={approver2}
                  onChange={(e) => setApprover2(e.target.value)}
                />
              </div>
            )}
          </div>

          {resError && (
            <div role="alert" className="tc-alert-error">
              {resError}
            </div>
          )}

          <Button disabled={registerMutation.isPending || isWrongNetwork} onClick={handleRegisterResource}>
            {registerMutation.isPending ? "Submitting tx…" : "Register resource"}
          </Button>
        </section>

        <section className="tc-card flex flex-col justify-between space-y-4 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Tag className="size-4 text-primary" aria-hidden="true" />
              <div>
                <h2 className="tc-section-title">Assign ABAC Attribute</h2>
                <p className="text-xs text-muted-foreground">
                  Hashed key/value pairs bound to a member wallet on-chain.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="attr-wallet" className="text-xs font-medium text-foreground">
                  Target Wallet
                </label>
                <input
                  id="attr-wallet"
                  className="tc-input font-mono text-xs"
                  placeholder="0x3c44..."
                  value={attrWallet}
                  onChange={(e) => setAttrWallet(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label htmlFor="attr-key" className="text-xs font-medium text-foreground">
                    Attribute Key
                  </label>
                  <input
                    id="attr-key"
                    className="tc-input text-xs"
                    placeholder="department"
                    value={userAttrKey}
                    onChange={(e) => setUserAttrKey(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="attr-val" className="text-xs font-medium text-foreground">
                    Attribute Value
                  </label>
                  <input
                    id="attr-val"
                    className="tc-input text-xs"
                    placeholder="engineering"
                    value={userAttrVal}
                    onChange={(e) => setUserAttrVal(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {attrError && (
              <div role="alert" className="tc-alert-error">
                {attrError}
              </div>
            )}
          </div>

          <Button
            variant="outline"
            disabled={setAttributeMutation.isPending || isWrongNetwork}
            onClick={handleSetAttribute}
          >
            {setAttributeMutation.isPending ? "Signing…" : "Set attribute"}
          </Button>
        </section>
      </div>

      {/* Resource Catalogue + On-chain Sync */}
      <section className="space-y-3">
        <h2 className="tc-section-title">Registered Resources ({resources.length})</h2>
        {resourcesQuery.isLoading ? (
          <CardListSkeleton count={3} />
        ) : resourcesQuery.error ? (
          <ErrorState message={errMsg(resourcesQuery.error)} onRetry={() => resourcesQuery.refetch()} />
        ) : resources.length === 0 ? (
          <EmptyState
            icon={<KeyRound className="size-5" />}
            title="No protected resources yet"
            description="Register your first Normal, Sensitive, or Critical resource above."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {resources.map((res) => (
              <article key={res.resourceId} className="tc-card space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-foreground">{decodeResourceName(res.resourceId)}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span>Owner:</span>
                      <AddressChip address={res.owner} />
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <StatusPill status={res.sensitivityLevel} />
                    {res.onChainExists === false ? (
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={syncMutation.isPending || isWrongNetwork}
                        onClick={() => syncMutation.mutate(res)}
                      >
                        <AlertTriangle className="size-3 text-warning" aria-hidden="true" />
                        Register on-chain
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-success-foreground">
                        <CheckCircle2 className="size-3.5" aria-hidden="true" />
                        Synced
                      </span>
                    )}
                  </div>
                </div>

                <AccessTierLadder
                  level={res.sensitivityLevel}
                  approver1={res.approver1}
                  approver2={res.approver2}
                  compact
                />
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Active Grants across Organization */}
      <section className="space-y-3">
        <h2 className="tc-section-title">Active Organization Grants ({activeGrants.length})</h2>
        {grantsQuery.isLoading ? (
          <CardListSkeleton count={2} />
        ) : grantsQuery.error ? (
          <ErrorState message={errMsg(grantsQuery.error)} onRetry={() => grantsQuery.refetch()} />
        ) : activeGrants.length === 0 ? (
          <EmptyState
            icon={<ShieldAlert className="size-5" />}
            title="No active resource grants"
            description="Approved time-bounded member grants appear here with immediate admin revocation controls."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeGrants.map((g) => (
              <article
                key={`${g.resourceId}-${g.requester}`}
                className="tc-card flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-foreground">{decodeResourceName(g.resourceId)}</h3>
                    <StatusPill status="Granted" />
                  </div>
                  <AddressChip address={g.requester} />
                  {g.decidedAt && (
                    <p className="text-xs text-muted-foreground tc-tabular">
                      Granted {formatDateTime(g.decidedAt)}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <ExpiryRing issuedAt={g.decidedAt ?? g.requestedAt} expiresAt={g.expiresAt ?? null} size={52} />
                  <Button
                    size="xs"
                    variant="destructive"
                    disabled={isWrongNetwork}
                    onClick={() => setRevokeGrantTarget(g)}
                  >
                    <Ban className="size-3" aria-hidden="true" />
                    Revoke
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(revokeGrantTarget)}
        onOpenChange={(open) => !open && setRevokeGrantTarget(null)}
        title="Revoke active access grant?"
        description={
          revokeGrantTarget
            ? `Immediately revokes access to "${decodeResourceName(revokeGrantTarget.resourceId)}" on-chain.`
            : ""
        }
        confirmLabel="Revoke access"
        variant="destructive"
        isPending={revokeGrantMutation.isPending}
        onConfirm={() => revokeGrantTarget && revokeGrantMutation.mutate(revokeGrantTarget)}
      />
    </div>
  );
}
