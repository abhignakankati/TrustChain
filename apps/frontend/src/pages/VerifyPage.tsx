import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { fmt } from "@/hooks/useCredentials";

interface Result {
  valid: boolean;
  credentialType?: string;
  issuer?: string;
  subject?: string;
  issuedAt?: string;
  error?: string;
}

/** Public page: no wallet or account needed. Always reflects the live on-chain status. */
export function VerifyPage() {
  const { token } = useParams();
  const { data, isLoading, error } = useQuery<Result>({
    queryKey: ["verify", token],
    queryFn: async () => (await api.get(`/api/delegation/verify/${token}`)).data,
    retry: false,
  });

  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <div className="tc-card space-y-6 text-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Credential verification</h1>
          <p className="mt-1 text-xs text-muted-foreground">Live verification against on-chain TrustChain state</p>
        </div>

        {isLoading && <p className="text-sm text-muted-foreground">Checking the blockchain…</p>}
        {error && (
          <div role="alert" className="tc-alert-error text-left">
            Couldn't reach the verification service.
          </div>
        )}
        {data && (
          <div
            className={`space-y-2 rounded-xl border p-6 text-left ${
              data.valid ? "border-accent-border bg-accent-bg" : "border-destructive/40 bg-destructive/5"
            }`}
          >
            <p className={`text-lg font-semibold ${data.valid ? "text-primary" : "text-destructive"}`}>
              {data.valid ? "✓ Valid credential" : "✗ Not valid"}
            </p>
            {data.error && <p className="text-sm text-foreground">{data.error}</p>}
            {data.credentialType && (
              <p className="pt-2 text-sm">
                <span className="text-muted-foreground">Type:</span> <span className="font-medium">{data.credentialType}</span>
              </p>
            )}
            {data.issuer && (
              <p className="break-all text-sm">
                <span className="text-muted-foreground">Issuer:</span>{" "}
                <span className="font-mono text-xs">{data.issuer}</span>
              </p>
            )}
            {data.subject && (
              <p className="break-all text-sm">
                <span className="text-muted-foreground">Holder:</span>{" "}
                <span className="font-mono text-xs">{data.subject}</span>
              </p>
            )}
            {data.issuedAt && (
              <p className="text-sm">
                <span className="text-muted-foreground">Issued:</span> {fmt(data.issuedAt)}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
