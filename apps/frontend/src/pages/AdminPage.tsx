import { useState } from "react";
import { keccak256, toUtf8Bytes } from "ethers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { getIdentityContract, errMsg, useIdentity } from "@/hooks/useIdentity";

interface Profile { _id: string; name: string; email: string; department?: string; walletAddress?: string }

export function AdminPage() {
  const qc = useQueryClient();
  const { address } = useAuth();
  const { data: identity, isLoading: identityLoading, error: identityError } = useIdentity();
  const [approved, setApproved] = useState<string[]>([]);

  const isActiveAdmin = identity?.role === "admin" && identity?.status === "Active";

  const pending = useQuery<Profile[]>({
    queryKey: ["pending"],
    queryFn: async () => (await api.get("/api/users/pending")).data,
    refetchInterval: 5000,
    enabled: isActiveAdmin,
  });

  const activateAdmin = useMutation({
    mutationFn: async () => {
      if (!address) throw new Error("Wallet not connected");
      const contract = await getIdentityContract(true);
      if (identity?.status === "None") {
        const refHash = keccak256(toUtf8Bytes("bootstrap-admin"));
        await (await contract.registerIdentity(refHash)).wait();
      }
      await (await contract.approveIdentity(address)).wait();
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["identity"] });
      await qc.invalidateQueries({ queryKey: ["pending"] });
    },
  });

  const approve = useMutation({
    mutationFn: async (wallet: string) => {
      const contract = await getIdentityContract(true);
      const tx = await contract.approveIdentity(wallet);
      await tx.wait();
      return wallet;
    },
    onSuccess: (wallet) => {
      setApproved((a) => [...a, wallet]);
      qc.invalidateQueries({ queryKey: ["pending"] });
    },
  });

  if (identityLoading) {
    return <div className="tc-page text-sm text-muted-foreground">Checking admin identity…</div>;
  }

  if (identityError) {
    return (
      <div className="tc-page">
        <div role="alert" className="tc-alert-error">{errMsg(identityError)}</div>
      </div>
    );
  }

  if (identity && identity.role !== "admin") {
    return (
      <div className="tc-page">
        <div role="alert" className="tc-alert-error">This page is for administrators only.</div>
      </div>
    );
  }

  if (identity && identity.role === "admin" && identity.status !== "Active") {
    const canSelfActivate = identity.status === "None" || identity.status === "Pending";
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="tc-card space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Activate admin identity</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Your wallet holds <code className="font-mono">ADMIN_ROLE</code>, but its on-chain identity status is{" "}
            <strong>{identity.status}</strong>. Zero Trust checks require an Active on-chain identity before viewing
            pending approvals.
          </p>
          {activateAdmin.error && <div role="alert" className="tc-alert-error">{errMsg(activateAdmin.error)}</div>}
          {canSelfActivate ? (
            <Button disabled={activateAdmin.isPending} onClick={() => activateAdmin.mutate()}>
              {activateAdmin.isPending ? "Activating in MetaMask…" : "Register & activate admin identity"}
            </Button>
          ) : (
            <div role="alert" className="tc-alert-error">
              This admin identity is {identity.status.toLowerCase()} and cannot be self-activated.
            </div>
          )}
        </div>
      </div>
    );
  }

  const rows = (pending.data ?? []).filter((p) => p.walletAddress && !approved.includes(p.walletAddress));
  return (
    <div className="tc-page space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Pending approvals</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Approving sends a transaction from your wallet to the IdentityContract.
        </p>
      </div>

      {approve.error && <div role="alert" className="tc-alert-error">{errMsg(approve.error)}</div>}
      {pending.error && <div role="alert" className="tc-alert-error">{errMsg(pending.error)}</div>}
      {pending.isLoading && <p className="text-sm text-muted-foreground">Loading pending registrations…</p>}
      {pending.data && rows.length === 0 && (
        <div className="tc-card text-center text-sm text-muted-foreground">No one is waiting for approval.</div>
      )}

      <ul className="space-y-3">
        {rows.map((p) => (
          <li
            key={p._id}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5 shadow-xs"
          >
            <div className="min-w-0 space-y-1">
              <p className="font-semibold text-foreground">
                {p.name} <span className="text-sm font-normal text-muted-foreground">· {p.email}</span>
              </p>
              <p className="truncate font-mono text-xs text-muted-foreground">{p.walletAddress}</p>
              {p.department && <p className="text-xs text-muted-foreground">{p.department}</p>}
            </div>
            <Button size="sm" disabled={approve.isPending} onClick={() => approve.mutate(p.walletAddress!)}>
              {approve.isPending && approve.variables === p.walletAddress ? "Approving…" : "Approve"}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
