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
  const [approved, setApproved] = useState<string[]>([]); // hides rows until the indexer catches up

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
    return <p className="mx-auto max-w-3xl px-6 py-12 text-sm text-muted-foreground">Checking admin identity…</p>;
  }

  if (identityError) {
    return <p className="mx-auto max-w-3xl px-6 py-12 text-sm text-destructive">{errMsg(identityError)}</p>;
  }

  if (identity && identity.role !== "admin") {
    return <p className="mx-auto max-w-3xl px-6 py-12 text-destructive">This page is for administrators only.</p>;
  }

  if (identity && identity.role === "admin" && identity.status !== "Active") {
    const canSelfActivate = identity.status === "None" || identity.status === "Pending";
    return (
      <div className="mx-auto max-w-2xl px-6 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Activate admin identity</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your wallet holds <code className="font-mono">ADMIN_ROLE</code>, but its on-chain identity status is{" "}
          <strong>{identity.status}</strong>. Zero Trust checks require an Active on-chain identity before viewing
          pending approvals.
        </p>
        {activateAdmin.error && <p className="mt-4 text-sm text-destructive">{errMsg(activateAdmin.error)}</p>}
        {canSelfActivate ? (
          <Button className="mt-6" disabled={activateAdmin.isPending} onClick={() => activateAdmin.mutate()}>
            {activateAdmin.isPending ? "Activating in MetaMask…" : "Register & activate admin identity"}
          </Button>
        ) : (
          <p className="mt-4 text-sm text-destructive">
            This admin identity is {identity.status.toLowerCase()} and cannot be self-activated.
          </p>
        )}
      </div>
    );
  }

  const rows = (pending.data ?? []).filter((p) => p.walletAddress && !approved.includes(p.walletAddress));
  return (
    <div className="mx-auto max-w-4xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Pending approvals</h1>
      <p className="mt-2 text-sm text-muted-foreground">Approving sends a transaction from your wallet to the IdentityContract.</p>

      {approve.error && <p className="mt-4 text-sm text-destructive">{errMsg(approve.error)}</p>}
      {pending.error && (
        <div role="alert" className="mt-6 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {errMsg(pending.error)}
        </div>
      )}
      {pending.isLoading && <p className="mt-8 text-sm text-muted-foreground">Loading…</p>}
      {pending.data && rows.length === 0 && (
        <div className="mt-8 rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No one is waiting for approval.
        </div>
      )}

      <ul className="mt-6 space-y-3">
        {rows.map((p) => (
          <li key={p._id} className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-4">
            <div className="min-w-0">
              <p className="font-medium">{p.name} <span className="text-sm font-normal text-muted-foreground">· {p.email}</span></p>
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
