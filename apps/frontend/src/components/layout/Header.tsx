import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { EXPECTED_CHAIN_ID } from "@/lib/contracts";

function truncateAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function Header() {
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

  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary" />
          <span className="text-lg font-semibold">TrustChain</span>
        </div>

        <div className="flex items-center gap-4">
          {error && <span className="text-sm text-destructive">{error}</span>}

          {isAuthenticated && address ? (
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-accent-bg border border-accent-border px-3 py-1.5 font-mono text-sm text-accent-foreground">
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
