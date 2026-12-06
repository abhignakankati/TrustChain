import { useEffect, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { AlertTriangle, Lock, Smartphone, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useIdentity, errMsg } from "@/hooks/useIdentity";
import type { IdentityStatus, Role } from "@/api/schemas";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";
import { getHomeRouteForIdentity } from "./navigation";
import { getMetaMaskDeepLink, isMobileBrowser } from "@/lib/format";

export function GuardCard({
  icon,
  title,
  description,
  action,
  tone = "neutral",
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: "neutral" | "warning" | "danger";
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <div className="tc-card space-y-5 text-center">
        <div
          className={`mx-auto flex size-12 items-center justify-center rounded-full border ${
            tone === "danger"
              ? "border-danger-border bg-danger-bg text-danger-foreground"
              : tone === "warning"
                ? "border-warning-border bg-warning-bg text-warning-foreground"
                : "border-border bg-secondary text-primary"
          }`}
        >
          {icon}
        </div>
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {action && <div className="flex flex-wrap justify-center gap-2">{action}</div>}
      </div>
    </div>
  );
}

function RedirectWithToast({ to, message }: { to: string; message: string }) {
  useEffect(() => {
    toast.info(message);
  }, [message]);

  return <Navigate to={to} replace />;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const {
    isAuthenticated,
    isWrongNetwork,
    switchNetwork,
    connectAndSignIn,
    isConnecting,
    isMockMode,
    discoveredWallets,
  } = useAuth();

  if (!isAuthenticated) {
    const hasInjected =
      discoveredWallets.length > 0 || (typeof window !== "undefined" && Boolean(window.ethereum));

    if (!hasInjected && !isMockMode) {
      const mobile = isMobileBrowser();
      return (
        <GuardCard
          icon={mobile ? <Smartphone className="size-5" /> : <Wallet className="size-5" />}
          title={mobile ? "Open in MetaMask Mobile" : "MetaMask wallet required"}
          description={
            mobile
              ? "To sign in and sign transactions on a phone, open TrustChain inside the MetaMask Mobile in-app browser."
              : "TrustChain uses non-custodial Sign-In with Ethereum (SIWE). Install the MetaMask browser extension to connect and sign transactions."
          }
          tone="warning"
          action={
            mobile ? (
              <a
                href={getMetaMaskDeepLink()}
                className="inline-flex min-h-11 items-center justify-center rounded-4xl bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/80"
              >
                Open in MetaMask
              </a>
            ) : (
              <a
                href="https://metamask.io/download/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-4xl bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/80"
              >
                Install MetaMask
              </a>
            )
          }
        />
      );
    }

    return (
      <GuardCard
        icon={<Lock className="size-5" />}
        title="Sign in with your wallet"
        description="Connect your wallet and sign a SIWE challenge to open your TrustChain workspace."
        action={
          <Button onClick={() => connectAndSignIn()} disabled={isConnecting} className="min-h-11">
            {isConnecting ? "Connecting…" : "Connect Wallet"}
          </Button>
        }
      />
    );
  }

  if (isWrongNetwork) {
    return (
      <GuardCard
        icon={<AlertTriangle className="size-5" />}
        title="Wrong blockchain network"
        description="Switch MetaMask to the expected Hardhat / TrustChain network before reading or signing on-chain state."
        tone="warning"
        action={
          <Button onClick={switchNetwork} className="min-h-11">
            Switch network
          </Button>
        }
      />
    );
  }

  return <>{children}</>;
}

export function RequireRole({
  allowedStatuses = ["Active"],
  allowedRoles,
  children,
}: {
  allowedStatuses?: IdentityStatus[];
  allowedRoles?: Role[];
  children: ReactNode;
}) {
  const { data: identity, isLoading, error, refetch } = useIdentity();

  if (isLoading) {
    return (
      <div className="tc-page">
        <CardListSkeleton count={3} />
      </div>
    );
  }

  if (error || !identity) {
    return (
      <div className="tc-page">
        <ErrorState
          title="Unable to verify on-chain identity"
          message={errMsg(error)}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  if (identity.status === "None" && !allowedStatuses.includes("None")) {
    if (identity.roles.includes("admin") && allowedRoles?.includes("admin")) {
      return <>{children}</>;
    }
    return <Navigate to="/register" replace />;
  }

  if (identity.status === "Pending" && !allowedStatuses.includes("Pending")) {
    if (identity.roles.includes("admin") && allowedRoles?.includes("admin")) {
      return <>{children}</>;
    }
    return <Navigate to="/pending" replace />;
  }

  if (
    (identity.status === "Suspended" || identity.status === "Revoked") &&
    !allowedStatuses.includes(identity.status)
  ) {
    return <Navigate to="/blocked" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(identity.role)) {
    const home = getHomeRouteForIdentity(identity.role, identity.status);
    return <RedirectWithToast to={home} message="Redirected to your assigned workspace." />;
  }

  return <>{children}</>;
}

export const RequireStatus = RequireRole;
