import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Award,
  FileCheck2,
  KeyRound,
  Link2,
  Lock,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useStatsQuery } from "@/hooks/useQueries";
import { IS_DEMO_MODE } from "@/api/client";
import { formatNumber, getMetaMaskDeepLink, isMobileBrowser } from "@/lib/format";
import { errMsg } from "@/hooks/useIdentity";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatCard } from "@/components/shared/StatCard";
import { StatGridSkeleton } from "@/components/shared/SkeletonSet";
import { ErrorState } from "@/components/shared/ErrorState";
import { HowItWorksFlow } from "@/components/shared/HowItWorksFlow";
import { DemoBadge } from "@/components/shared/DemoBadge";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Continuous Zero Trust",
    text: "Every protected API route verifies live on-chain identity status and role before returning data.",
  },
  {
    icon: Lock,
    title: "Off-chain PII Privacy",
    text: "Only salted keccak256 references and SHA-256 document fingerprints live on-chain—never raw personal data.",
  },
  {
    icon: KeyRound,
    title: "RBAC + ABAC Access Tiers",
    text: "Normal assets auto-grant on policy match; Sensitive requires 1 approver; Critical enforces 2 distinct sign-offs.",
  },
  {
    icon: FileCheck2,
    title: "Delegated & Local Verification",
    text: "Share time-limited verification links and check PDF/image SHA-256 hashes entirely inside the verifier's browser.",
  },
] as const;

export function HomePage() {
  const navigate = useNavigate();
  const {
    isAuthenticated,
    address,
    isConnecting,
    connectAndSignIn,
    connectWithProvider,
    discoveredWallets,
  } = useAuth();
  const stats = useStatsQuery();
  const [quickToken, setQuickToken] = useState("");
  const hasInjected =
    discoveredWallets.length > 0 || (typeof window !== "undefined" && Boolean(window.ethereum));
  const showMobileDeepLink = !hasInjected && !IS_DEMO_MODE && isMobileBrowser();

  const handleQuickVerify = (e: FormEvent) => {
    e.preventDefault();
    const raw = quickToken.trim();
    if (!raw) return;
    const extracted = raw.includes("/verify/")
      ? raw.split("/verify/").pop()?.split(/[?#]/)[0] ?? ""
      : raw;
    if (extracted) {
      navigate(`/verify/${encodeURIComponent(extracted)}`);
    }
  };

  return (
    <div className="tc-page space-y-12 py-8 sm:py-12">
      {/* Hero */}
      <section className="tc-card relative overflow-hidden bg-gradient-to-br from-card via-card to-accent-bg/50 p-7 sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-bg px-3 py-1 text-xs font-medium text-accent-foreground">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Decentralized Identity &amp; Zero Trust IAM
          </span>
          {IS_DEMO_MODE && <DemoBadge />}
        </div>

        <h1 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          TrustChain — Verifiable Credentials &amp; Zero Trust Access Control
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Non-custodial wallet authentication, issuer-signed document proofs, and tiered on-chain policy enforcement—built
          so every identity check and audit trail is cryptographically verifiable.
        </p>

        {isAuthenticated ? (
          <div className="mt-7 rounded-xl border border-accent-border bg-accent-bg p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Connected wallet</p>
            <p className="mt-1 break-all font-mono text-sm text-foreground">{address}</p>
          </div>
        ) : (
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {showMobileDeepLink ? (
              <a
                href={getMetaMaskDeepLink()}
                className={cn(buttonVariants({ size: "lg" }), "min-h-11 gap-2")}
              >
                <Smartphone className="size-4" aria-hidden="true" />
                Open in MetaMask
              </a>
            ) : (
              <Button size="lg" onClick={connectAndSignIn} disabled={isConnecting} className="min-h-11">
                <Wallet className="size-4" aria-hidden="true" />
                {isConnecting ? "Connecting…" : "Connect Wallet with SIWE"}
              </Button>
            )}

            <Link to="/check" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "min-h-11")}>
              <FileCheck2 className="size-4" aria-hidden="true" />
              Check Document Integrity
            </Link>

            <span className="w-full text-xs text-muted-foreground sm:w-auto sm:pl-1">
              Non-custodial sign-in — your private key never leaves your wallet.
            </span>
          </div>
        )}

        {!isAuthenticated && discoveredWallets.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-xs">
            <span className="text-muted-foreground">Detected browser wallets:</span>
            {discoveredWallets.map((w) => (
              <button
                key={w.uuid}
                type="button"
                disabled={isConnecting}
                onClick={() => connectWithProvider(w.provider)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-accent-bg"
              >
                {w.icon && <img src={w.icon} alt="" className="size-3.5 rounded-sm" />}
                <span>{w.name}</span>
              </button>
            ))}
          </div>
        )}

        {!isAuthenticated && (
          <form
            onSubmit={handleQuickVerify}
            className="mt-5 flex flex-col gap-2 rounded-xl border border-border/80 bg-background/70 p-3 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-foreground sm:shrink-0">
              <Link2 className="size-3.5 text-primary" aria-hidden="true" />
              <span>Public Credential Check:</span>
            </div>
            <input
              type="text"
              aria-label="Paste verification link or token"
              value={quickToken}
              onChange={(e) => setQuickToken(e.target.value)}
              placeholder="Paste /verify/<token> URL or token…"
              className="h-8 flex-1 rounded-lg border border-input bg-background px-2.5 font-mono text-xs outline-none focus:border-primary"
            />
            <Button type="submit" size="xs" variant="secondary" disabled={!quickToken.trim()}>
              Verify Link
              <ArrowRight className="size-3" aria-hidden="true" />
            </Button>
          </form>
        )}
      </section>

      {/* Live System Stats */}
      <section aria-label="Live TrustChain system metrics" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="tc-section-title">Live Network Telemetry</h2>
          {stats.data?.isDemo && <DemoBadge />}
        </div>

        {stats.isLoading ? (
          <StatGridSkeleton count={4} />
        ) : stats.error ? (
          <ErrorState
            title="Live system stats unavailable"
            message={errMsg(stats.error)}
            onRetry={() => stats.refetch()}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Active Identities"
              value={formatNumber(stats.data?.activeIdentities ?? 0)}
              hint="Verified on IdentityContract"
              icon={<Users className="size-4" />}
              isDemo={stats.data?.isDemo}
            />
            <StatCard
              label="Credentials Issued"
              value={formatNumber(stats.data?.credentialsIssued ?? 0)}
              hint="Anchored via SHA-256 + IPFS"
              icon={<Award className="size-4" />}
              isDemo={stats.data?.isDemo}
            />
            <StatCard
              label="Protected Resources"
              value={formatNumber(stats.data?.resourcesProtected ?? 0)}
              hint="Normal, Sensitive & Critical"
              icon={<KeyRound className="size-4" />}
              isDemo={stats.data?.isDemo}
            />
            <StatCard
              label="Audit Events Indexed"
              value={formatNumber(stats.data?.auditEventsAnchored ?? 0)}
              hint="Tamper-evident event log"
              icon={<Activity className="size-4" />}
              isDemo={stats.data?.isDemo}
            />
          </div>
        )}
      </section>

      {/* Interactive How-It-Works Flow */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="tc-section-title">How TrustChain Works</h2>
          <p className="text-sm text-muted-foreground">
            Select each stage to inspect what stays on-chain versus protected off-chain.
          </p>
        </div>
        <HowItWorksFlow />
      </section>

      {/* Security Features Grid */}
      <section className="space-y-4">
        <h2 className="tc-section-title">Zero Trust Architecture Highlights</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="tc-card flex items-start gap-3.5 p-5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-bg text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
                  <p className="text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
