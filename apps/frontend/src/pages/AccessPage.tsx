import { useState } from "react";
import { encodeBytes32String, isAddress, keccak256, toUtf8Bytes, ZeroAddress, ZeroHash } from "ethers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { errMsg, useIdentity } from "@/hooks/useIdentity";
import { useAuth } from "@/context/AuthContext";
import { getAccessContract, resourceName, type AccessReq, type Resource } from "@/hooks/useAccess";

const TONE = {
  Normal: "border border-accent-border bg-accent-bg text-accent-foreground",
  Sensitive: "border border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300",
  Critical: "border border-destructive/30 bg-destructive/10 text-destructive",
};
const HINT = {
  Normal: "Granted automatically if RBAC + ABAC policy passes",
  Sensitive: "Requires 1 designated approver sign-off",
  Critical: "Requires 2 distinct designated approvers",
};

const ROLE_OPTIONS = [
  { value: "", label: "Any active identity" },
  { value: "ADMIN_ROLE", label: "ADMIN_ROLE" },
  { value: "ISSUER_ROLE", label: "ISSUER_ROLE" },
  { value: "VERIFIER_ROLE", label: "VERIFIER_ROLE" },
];

export function AccessPage() {
  const qc = useQueryClient();
  const { address } = useAuth();
  const { data: identity } = useIdentity();
  const isAdmin = identity?.role === "admin";
  const poll = { refetchInterval: 5000 };

  const [requested, setRequested] = useState<string[]>([]);
  const [decided, setDecided] = useState<string[]>([]);
  const [revokedKeys, setRevokedKeys] = useState<string[]>([]);

  // Admin registerResource form
  const [resName, setResName] = useState("");
  const [resLevel, setResLevel] = useState<0 | 1 | 2>(0);
  const [approver1, setApprover1] = useState("");
  const [approver2, setApprover2] = useState("");
  const [requiredRole, setRequiredRole] = useState("");
  const [attrKey, setAttrKey] = useState("");
  const [attrValue, setAttrValue] = useState("");
  const [adminFormError, setAdminFormError] = useState<string | null>(null);
  const [adminSuccess, setAdminSuccess] = useState<string | null>(null);

  // Admin setAttribute form
  const [attrWallet, setAttrWallet] = useState("");
  const [userAttrKey, setUserAttrKey] = useState("");
  const [userAttrVal, setUserAttrVal] = useState("");
  const [attrError, setAttrError] = useState<string | null>(null);
  const [attrSuccess, setAttrSuccess] = useState<string | null>(null);

  const resources = useQuery<Resource[]>({
    queryKey: ["resources"],
    queryFn: async () => (await api.get("/api/access/resources")).data,
    ...poll,
  });
  const mine = useQuery<AccessReq[]>({
    queryKey: ["my-requests"],
    queryFn: async () => (await api.get("/api/access/my-requests")).data,
    ...poll,
  });
  const toApprove = useQuery<AccessReq[]>({
    queryKey: ["to-approve"],
    queryFn: async () => (await api.get("/api/access/pending-for-me")).data,
    ...poll,
  });
  const activeGrants = useQuery<AccessReq[]>({
    queryKey: ["active-grants"],
    queryFn: async () => (await api.get("/api/access/grants")).data,
    enabled: isAdmin && identity?.status === "Active",
    ...poll,
  });

  const request = useMutation({
    mutationFn: async (id: string) => {
      const c = await getAccessContract(true);
      await (await c.requestAccess(id)).wait();
      return id;
    },
    onSuccess: (id) => {
      setRequested((r) => [...r, id]);
      qc.invalidateQueries({ queryKey: ["my-requests"] });
      qc.invalidateQueries({ queryKey: ["to-approve"] });
    },
  });

  const decide = useMutation({
    mutationFn: async ({ r, approve }: { r: AccessReq; approve: boolean }) => {
      const c = await getAccessContract(true);
      await (await (approve ? c.approveAccess(r.resourceId, r.requester) : c.denyAccess(r.resourceId, r.requester))).wait();
      return `${r.resourceId}:${r.requester}`;
    },
    onSuccess: (key) => {
      setDecided((d) => [...d, key]);
      qc.invalidateQueries({ queryKey: ["to-approve"] });
      qc.invalidateQueries({ queryKey: ["active-grants"] });
    },
  });

  const revoke = useMutation({
    mutationFn: async ({ resourceId, requester }: { resourceId: string; requester: string }) => {
      const c = await getAccessContract(true);
      await (await c.revokeAccess(resourceId, requester)).wait();
      return `${resourceId}:${requester}`;
    },
    onSuccess: (key) => {
      setRevokedKeys((k) => [...k, key]);
      qc.invalidateQueries({ queryKey: ["active-grants"] });
      qc.invalidateQueries({ queryKey: ["my-requests"] });
    },
  });

  const registerResource = useMutation({
    mutationFn: async () => {
      const c = await getAccessContract(true);
      const id = encodeBytes32String(resName.trim());
      const owner = address ?? ZeroAddress;
      const roleHash = requiredRole ? keccak256(toUtf8Bytes(requiredRole)) : ZeroHash;
      const keyHash = attrKey.trim() ? keccak256(toUtf8Bytes(attrKey.trim())) : ZeroHash;
      const valHash = attrKey.trim() && attrValue.trim() ? keccak256(toUtf8Bytes(attrValue.trim())) : ZeroHash;
      const a1 = resLevel === 0 ? ZeroAddress : approver1.trim();
      const a2 = resLevel === 2 ? approver2.trim() : ZeroAddress;
      await (await c.registerResource(id, owner, resLevel, roleHash, keyHash, valHash, a1, a2)).wait();
    },
    onSuccess: () => {
      setAdminSuccess(`Registered "${resName.trim()}" on-chain.`);
      setResName("");
      setApprover1("");
      setApprover2("");
      setRequiredRole("");
      setAttrKey("");
      setAttrValue("");
      qc.invalidateQueries({ queryKey: ["resources"] });
    },
  });

  const setAttribute = useMutation({
    mutationFn: async () => {
      const c = await getAccessContract(true);
      const keyHash = keccak256(toUtf8Bytes(userAttrKey.trim()));
      const valHash = keccak256(toUtf8Bytes(userAttrVal.trim()));
      await (await c.setAttribute(attrWallet.trim(), keyHash, valHash)).wait();
    },
    onSuccess: () => {
      setAttrSuccess(`Attribute "${userAttrKey.trim()}" updated on-chain for ${attrWallet.trim()}.`);
      setAttrWallet("");
      setUserAttrKey("");
      setUserAttrVal("");
    },
  });

  const submitResource = () => {
    setAdminFormError(null);
    setAdminSuccess(null);
    const trimmed = resName.trim();
    if (!trimmed || new TextEncoder().encode(trimmed).length > 31) {
      return setAdminFormError("Enter a resource name (1–31 bytes, e.g. 'Finance Vault').");
    }
    if (resLevel >= 1 && !isAddress(approver1.trim())) {
      return setAdminFormError("Sensitive and Critical resources require a valid Approver 1 wallet address.");
    }
    if (resLevel === 2 && !isAddress(approver2.trim())) {
      return setAdminFormError("Critical resources require a valid Approver 2 wallet address.");
    }
    if (resLevel === 2 && approver1.trim().toLowerCase() === approver2.trim().toLowerCase()) {
      return setAdminFormError("Critical resources require two distinct approver addresses.");
    }
    registerResource.mutate();
  };

  const submitAttribute = () => {
    setAttrError(null);
    setAttrSuccess(null);
    if (!isAddress(attrWallet.trim())) {
      return setAttrError("Enter a valid active wallet address.");
    }
    if (!userAttrKey.trim() || !userAttrVal.trim()) {
      return setAttrError("Both attribute key and value are required.");
    }
    setAttribute.mutate();
  };

  const syncResourceOnChain = useMutation({
    mutationFn: async (res: Resource) => {
      const c = await getAccessContract(true);
      const owner = address ?? ZeroAddress;
      const level = res.sensitivityLevel === "Critical" ? 2 : res.sensitivityLevel === "Sensitive" ? 1 : 0;
      const a1 = level === 0 ? ZeroAddress : res.approver1 || owner;
      const a2 = level === 2 ? res.approver2 || owner : ZeroAddress;
      await (
        await c.registerResource(
          res.resourceId,
          owner,
          level,
          res.requiredRole || ZeroHash,
          res.requiredAttributeKey || ZeroHash,
          res.requiredAttributeValue || ZeroHash,
          a1,
          a2
        )
      ).wait();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["resources"] });
    },
  });

  const byResource = Object.fromEntries((mine.data ?? []).map((r) => [r.resourceId, r]));
  const approvals = (toApprove.data ?? []).filter((r) => !decided.includes(`${r.resourceId}:${r.requester}`));
  const grants = (activeGrants.data ?? []).filter((g) => !revokedKeys.includes(`${g.resourceId}:${g.requester}`));
  const nameOf = (id: string) => resourceName(id);

  return (
    <div className="tc-page space-y-10">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Resource access</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Zero Trust RBAC + ABAC enforcement on-chain. Normal resources auto-grant when policy passes; Sensitive and
          Critical resources require designated approver signatures.
        </p>
      </div>

      {(request.error || decide.error || revoke.error || syncResourceOnChain.error) && (
        <div role="alert" className="tc-alert-error">
          {errMsg(request.error ?? decide.error ?? revoke.error ?? syncResourceOnChain.error)}
        </div>
      )}

      {approvals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Waiting for your approval</h2>
          <ul className="space-y-3">
            {approvals.map((r) => (
              <li
                key={`${r.resourceId}:${r.requester}`}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent-border bg-accent-bg p-4 shadow-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-foreground">{nameOf(r.resourceId)}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">Requested by {r.requester}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ r, approve: true })}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={decide.isPending}
                    onClick={() => decide.mutate({ r, approve: false })}
                  >
                    Deny
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Resources</h2>
          <span className="text-xs text-muted-foreground">{resources.data?.length ?? 0} indexed</span>
        </div>

        {resources.isLoading && <p className="text-sm text-muted-foreground">Loading resources…</p>}
        {resources.error && (
          <div role="alert" className="tc-alert-error">
            {errMsg(resources.error)}
          </div>
        )}
        {resources.data?.length === 0 && (
          <div className="tc-card text-center text-sm text-muted-foreground">
            No resources are registered yet. {isAdmin ? "Register one below to get started." : ""}
          </div>
        )}

        <ul className="space-y-3">
          {resources.data?.map((res) => {
            const req = byResource[res.resourceId];
            const granted = req?.currentlyGranted;
            const pending = req?.status === "Pending" || (requested.includes(res.resourceId) && !req?.decidedAt);
            const hasPolicy = !!(res.requiredRole || res.requiredAttributeKey);
            return (
              <li
                key={res.resourceId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-xs transition-colors hover:border-primary/40"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">{nameOf(res.resourceId)}</span>
                    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${TONE[res.sensitivityLevel]}`}>
                      {res.sensitivityLevel}
                    </span>
                    {hasPolicy && (
                      <span className="rounded-md border border-border bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                        Policy gated
                      </span>
                    )}
                    {res.onChainExists === false && (
                      <span className="rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
                        Not on active chain
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {HINT[res.sensitivityLevel]}
                    {req?.status === "Denied" && !granted ? " · Last request denied (re-requestable)" : ""}
                    {req?.status === "Granted" && !granted ? " · Previous grant revoked" : ""}
                  </p>
                  {res.approver1 && (
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      Approver 1: {res.approver1}
                      {res.approver2 ? ` · Approver 2: ${res.approver2}` : ""}
                    </p>
                  )}
                </div>

                {res.onChainExists === false ? (
                  isAdmin ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={syncResourceOnChain.isPending}
                      onClick={() => syncResourceOnChain.mutate(res)}
                    >
                      {syncResourceOnChain.isPending && syncResourceOnChain.variables?.resourceId === res.resourceId
                        ? "Registering…"
                        : "Register on-chain"}
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Awaiting admin registration</span>
                  )
                ) : granted ? (
                  <span className="rounded-md border border-accent-border bg-accent-bg px-3 py-1.5 text-xs font-semibold text-accent-foreground">
                    ✓ Access granted
                  </span>
                ) : pending ? (
                  <span className="rounded-md border border-border bg-secondary px-3 py-1.5 text-xs font-medium text-muted-foreground">
                    Pending approval…
                  </span>
                ) : (
                  <Button
                    size="sm"
                    disabled={request.isPending}
                    onClick={() => request.mutate(res.resourceId)}
                  >
                    {request.isPending && request.variables === res.resourceId
                      ? "Confirm in wallet…"
                      : req?.status === "Denied" || (req?.status === "Granted" && !granted)
                        ? "Request again"
                        : "Request access"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {isAdmin && (
        <section className="space-y-6 border-t border-border pt-8">
          <div>
            <h2 className="text-xl font-semibold">Admin access controls</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Manage on-chain resources, ABAC attributes, and active access revocations directly from your admin wallet.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="tc-card space-y-4">
              <h3 className="text-base font-semibold">Register resource</h3>
              <label className="tc-label">
                Resource name (max 31 bytes)
                <input
                  className="tc-input"
                  placeholder="e.g. Finance Vault"
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="tc-label">
                  Sensitivity tier
                  <select
                    className="tc-input"
                    value={resLevel}
                    onChange={(e) => setResLevel(Number(e.target.value) as 0 | 1 | 2)}
                  >
                    <option value={0}>Normal (auto-grant)</option>
                    <option value={1}>Sensitive (1 approver)</option>
                    <option value={2}>Critical (2 distinct approvers)</option>
                  </select>
                </label>
                <label className="tc-label">
                  Required role (RBAC)
                  <select
                    className="tc-input"
                    value={requiredRole}
                    onChange={(e) => setRequiredRole(e.target.value)}
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {resLevel >= 1 && (
                <label className="tc-label">
                  Approver 1 wallet
                  <input
                    className="tc-input font-mono"
                    placeholder="0x…"
                    value={approver1}
                    onChange={(e) => setApprover1(e.target.value)}
                  />
                </label>
              )}

              {resLevel === 2 && (
                <label className="tc-label">
                  Approver 2 wallet (must differ from Approver 1)
                  <input
                    className="tc-input font-mono"
                    placeholder="0x…"
                    value={approver2}
                    onChange={(e) => setApprover2(e.target.value)}
                  />
                </label>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="tc-label">
                  ABAC key (optional)
                  <input
                    className="tc-input"
                    placeholder="e.g. clearance"
                    value={attrKey}
                    onChange={(e) => setAttrKey(e.target.value)}
                  />
                </label>
                <label className="tc-label">
                  ABAC value
                  <input
                    className="tc-input"
                    placeholder="e.g. top-secret"
                    value={attrValue}
                    onChange={(e) => setAttrValue(e.target.value)}
                  />
                </label>
              </div>

              {(adminFormError || registerResource.error) && (
                <p className="tc-alert-error">{adminFormError ?? errMsg(registerResource.error)}</p>
              )}
              {adminSuccess && <p className="tc-alert-success">{adminSuccess}</p>}

              <Button className="w-full" disabled={registerResource.isPending} onClick={submitResource}>
                {registerResource.isPending ? "Registering on-chain…" : "Register resource"}
              </Button>
            </div>

            <div className="tc-card space-y-4">
              <h3 className="text-base font-semibold">Assign ABAC attribute</h3>
              <p className="text-xs text-muted-foreground">
                Sets an on-chain <code className="font-mono">bytes32</code> attribute for an active identity to satisfy
                attribute-gated resource policies.
              </p>
              <label className="tc-label">
                Target active wallet
                <input
                  className="tc-input font-mono"
                  placeholder="0x…"
                  value={attrWallet}
                  onChange={(e) => setAttrWallet(e.target.value)}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="tc-label">
                  Attribute key
                  <input
                    className="tc-input"
                    placeholder="clearance"
                    value={userAttrKey}
                    onChange={(e) => setUserAttrKey(e.target.value)}
                  />
                </label>
                <label className="tc-label">
                  Attribute value
                  <input
                    className="tc-input"
                    placeholder="top-secret"
                    value={userAttrVal}
                    onChange={(e) => setUserAttrVal(e.target.value)}
                  />
                </label>
              </div>

              {(attrError || setAttribute.error) && (
                <p className="tc-alert-error">{attrError ?? errMsg(setAttribute.error)}</p>
              )}
              {attrSuccess && <p className="tc-alert-success">{attrSuccess}</p>}

              <Button className="w-full" variant="outline" disabled={setAttribute.isPending} onClick={submitAttribute}>
                {setAttribute.isPending ? "Saving on-chain…" : "Set attribute"}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-semibold">Active grants</h3>
            {activeGrants.isLoading && <p className="text-sm text-muted-foreground">Loading active grants…</p>}
            {activeGrants.error && <p className="tc-alert-error">{errMsg(activeGrants.error)}</p>}
            {activeGrants.data && grants.length === 0 && (
              <div className="tc-card text-center text-sm text-muted-foreground">No active grants to display.</div>
            )}
            <ul className="space-y-2.5">
              {grants.map((g) => {
                const key = `${g.resourceId}:${g.requester}`;
                return (
                  <li
                    key={key}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">{nameOf(g.resourceId)}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">Granted to {g.requester}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={revoke.isPending}
                      onClick={() => revoke.mutate({ resourceId: g.resourceId, requester: g.requester })}
                    >
                      {revoke.isPending ? "Revoking…" : "Revoke access"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
