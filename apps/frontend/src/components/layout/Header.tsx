import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useIdentity } from "@/hooks/useIdentity";
import { Button } from "@/components/ui/button";
import { EXPECTED_CHAIN_ID } from "@/lib/contracts";

function truncateAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  issuer: "Issuer",
  verifier: "Verifier",
  user: "Member",
};

export function Header() {
  const { pathname } = useLocation();
  const {
    address,
    isAuthenticated,
    isConnecting,
    chainId,
    isWrongNetwork,
    error,
    connectAndSignIn,
    switchNetwork,
    signOut,
  } = useAuth();
  const { data: identity } = useIdentity();

  const navLinks = isAuthenticated
    ? identity?.status === "Active"
      ? [
          { to: "/dashboard", label: "Dashboard" },
          { to: "/credentials", label: "Credentials" },
          { to: "/access", label: "Access" },
          ...(identity.role === "issuer" ? [{ to: "/issuer", label: "Issue" }] : []),
          ...(identity.role === "admin" ? [{ to: "/admin", label: "Admin" }] : []),
        ]
      : identity?.role === "admin"
        ? [
            { to: "/admin", label: "Admin" },
            { to: "/access", label: "Access" },
          ]
        : identity?.status === "Pending"
          ? [{ to: "/pending", label: "Pending status" }]
          : identity?.status === "None"
            ? [{ to: "/register", label: "Register" }]
            : []
    : [];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground shadow-xs">
              TC
            </div>
            <span className="text-lg font-semibold tracking-tight text-foreground">TrustChain</span>
          </Link>

          {navLinks.length > 0 && (
            <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
              {navLinks.map((item) => {
                const active = pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-accent-bg text-accent-foreground border border-accent-border"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          {error && <span className="max-w-xs truncate text-xs text-destructive sm:text-sm">{error}</span>}

          {chainId !== null && (
            <span
              title={`Connected EVM Chain ID: ${chainId}`}
              className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium sm:inline-flex ${
                isWrongNetwork
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : "border-border bg-secondary text-secondary-foreground"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${isWrongNetwork ? "bg-destructive" : "bg-primary"}`} />
              Chain {chainId}
            </span>
          )}

          {isAuthenticated && address ? (
            <div className="flex items-center gap-2">
              {identity && (
                <span className="hidden rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary sm:inline-block">
                  {ROLE_LABELS[identity.role] ?? identity.role}
                </span>
              )}
              <span className="rounded-md border border-accent-border bg-accent-bg px-3 py-1.5 font-mono text-xs text-accent-foreground sm:text-sm">
                {truncateAddress(address)}
              </span>
              <Button variant="outline" size="sm" onClick={signOut}>
                Sign out
              </Button>
            </div>
          ) : (
            <Button onClick={connectAndSignIn} disabled={isConnecting}>
              {isConnecting ? "Connecting..." : "Connect Wallet"}
            </Button>
          )}
        </div>
      </div>

      {navLinks.length > 0 && (
        <nav
          aria-label="Mobile navigation"
          className="flex items-center gap-1 overflow-x-auto border-t border-border/60 px-4 py-2 md:hidden"
        >
          {navLinks.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-accent-bg text-accent-foreground border border-accent-border"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}

      {isWrongNetwork && (
        <div
          role="alert"
          className="border-t border-destructive/30 bg-destructive/10 px-6 py-2.5 text-sm text-destructive"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <span>
              Wrong network detected (Chain ID {chainId}). Please switch to the right network (Chain ID{" "}
              {EXPECTED_CHAIN_ID}).
            </span>
            <Button size="sm" variant="outline" onClick={switchNetwork}>
              Switch network
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
