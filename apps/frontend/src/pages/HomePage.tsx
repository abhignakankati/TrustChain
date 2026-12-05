import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";

const PILLARS = [
  {
    title: "Decentralized Identity",
    text: "Self-sovereign wallet registration with off-chain PII hashing and admin lifecycle governance.",
  },
  {
    title: "Verifiable Credentials",
    text: "Issuer-signed SHA-256 document proofs stored on-chain with instant revocation and share links.",
  },
  {
    title: "Zero Trust Access Control",
    text: "Live on-chain status checks plus RBAC/ABAC policy tiers across Normal, Sensitive, and Critical assets.",
  },
] as const;

export function HomePage() {
  const { isAuthenticated, address, isConnecting, connectAndSignIn } = useAuth();

  return (
    <div className="tc-page space-y-12">
      <section className="tc-card relative overflow-hidden bg-gradient-to-br from-card via-card to-accent-bg/60 p-8 sm:p-10">
        <span className="inline-flex items-center rounded-full border border-accent-border bg-accent-bg px-3 py-1 text-xs font-medium text-accent-foreground">
          Zero Trust &amp; Web3 Identity
        </span>
        <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          TrustChain — Decentralized Identity &amp; Zero Trust Security
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Secure credential verification and controlled resource access, backed by on-chain identity, role-based and
          attribute-based access control, and an immutable audit trail.
        </p>

        {isAuthenticated ? (
          <div className="mt-8 rounded-xl border border-accent-border bg-accent-bg p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Connected wallet</p>
            <p className="mt-1 break-all font-mono text-sm text-foreground">{address}</p>
          </div>
        ) : (
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button onClick={connectAndSignIn} disabled={isConnecting}>
              {isConnecting ? "Connecting…" : "Connect Wallet with SIWE"}
            </Button>
            <span className="text-xs text-muted-foreground">
              Sign in with MetaMask — your private key never leaves your browser.
            </span>
          </div>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {PILLARS.map((item) => (
          <div key={item.title} className="tc-card space-y-2">
            <h2 className="text-base font-semibold text-foreground">{item.title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{item.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
