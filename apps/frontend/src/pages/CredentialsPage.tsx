import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/hooks/useIdentity";
import { StatusBadge, fmt, type Cred } from "@/hooks/useCredentials";

export function CredentialsPage() {
  const [hours, setHours] = useState(48);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState<string | null>(null);

  const mine = useQuery<Cred[]>({
    queryKey: ["mine"],
    queryFn: async () => (await api.get("/api/credentials/mine")).data,
    refetchInterval: 5000,
  });

  const share = useMutation({
    mutationFn: async (credentialId: string) => {
      const { data } = await api.post("/api/delegation/grant", { credentialId, durationHours: hours });
      return { credentialId, url: `${window.location.origin}/verify/${data.token}` };
    },
    onSuccess: ({ credentialId, url }) => setLinks((l) => ({ ...l, [credentialId]: url })),
  });

  const copy = async (id: string) => {
    await navigator.clipboard.writeText(links[id]);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="tc-page space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">My credentials</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Share a time-limited link so someone can verify a credential without an account.
          </p>
        </div>
        <label className="tc-label flex items-center gap-2">
          <span>Link valid for</span>
          <select
            className="rounded-lg border border-input bg-background px-3 py-1.5 text-sm outline-none focus:border-primary"
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
          >
            <option value={24}>24 hours</option>
            <option value={48}>48 hours</option>
            <option value={168}>7 days</option>
          </select>
        </label>
      </div>

      {mine.isLoading && <p className="text-sm text-muted-foreground">Loading your credentials…</p>}
      {mine.error && <div role="alert" className="tc-alert-error">{errMsg(mine.error)}</div>}
      {mine.data?.length === 0 && (
        <div className="tc-card text-center text-sm text-muted-foreground">No credentials yet.</div>
      )}
      {share.error && <div role="alert" className="tc-alert-error">{errMsg(share.error)}</div>}

      <ul className="space-y-3">
        {mine.data?.map((c) => (
          <li key={c.credentialId} className="tc-card space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">
                  {c.credentialType} <StatusBadge status={c.status} />
                </p>
                <p className="truncate font-mono text-xs text-muted-foreground">Issuer {c.issuer}</p>
                <p className="text-xs text-muted-foreground">
                  Issued {fmt(c.issuedAt)} · Expires {fmt(c.expiresAt)} ·{" "}
                  <a
                    className="font-medium text-primary underline underline-offset-2"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://gateway.pinata.cloud/ipfs/${c.ipfsHash}`}
                  >
                    Document
                  </a>
                </p>
              </div>
              {c.status === "Active" && (
                <Button size="sm" variant="outline" disabled={share.isPending} onClick={() => share.mutate(c.credentialId)}>
                  {share.isPending && share.variables === c.credentialId ? "Creating…" : "Share link"}
                </Button>
              )}
            </div>
            {links[c.credentialId] && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <input
                  readOnly
                  value={links[c.credentialId]}
                  className="min-w-0 flex-1 rounded-lg border border-input bg-secondary/40 px-3 py-1.5 font-mono text-xs"
                />
                <Button size="sm" onClick={() => copy(c.credentialId)}>
                  {copied === c.credentialId ? "Copied ✓" : "Copy"}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
