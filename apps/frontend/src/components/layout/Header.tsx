import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowLeftRight,
  ChevronDown,
  Copy,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { useIdentity } from "@/hooks/useIdentity";
import { EXPECTED_CHAIN_ID } from "@/lib/contracts";
import { getShortcutHint } from "@/lib/format";
import { MOCK_WALLET_PRESETS } from "@/chain/contracts";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NetworkBadge } from "@/components/shared/NetworkBadge";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { ThemeToggle } from "@/components/shared/ThemeToggle";
import { ZeroTrustIndicator } from "@/components/shared/ZeroTrustIndicator";
import { NotificationCenter } from "@/components/shared/NotificationCenter";
import { DemoBadge } from "@/components/shared/DemoBadge";
import { shortenHex } from "@/components/shared/AddressChip";
import { WORKSPACE_META } from "./navigation";
import { cn } from "@/lib/utils";

export function Header({
  sidebarCollapsed,
  onToggleSidebar,
  onOpenMobileNav,
  onOpenCommandPalette,
  showSidebarToggle = false,
}: {
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenMobileNav?: () => void;
  onOpenCommandPalette?: () => void;
  showSidebarToggle?: boolean;
}) {
  const navigate = useNavigate();
  const {
    address,
    isAuthenticated,
    isConnecting,
    chainId,
    isWrongNetwork,
    error,
    isMockMode,
    discoveredWallets,
    connectAndSignIn,
    connectWithProvider,
    connectDemoWallet,
    switchNetwork,
    setActiveRoleOverride,
    signOut,
  } = useAuth();
  const { data: identity } = useIdentity();
  const [copied, setCopied] = useState(false);

  const shortcut = getShortcutHint("K");
  const workspaceMeta = identity?.status === "Active" ? WORKSPACE_META[identity.role] : null;
  const hasMultipleRoles = (identity?.roles.length ?? 0) > 1;

  const copyAddress = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      toast.success("Wallet address copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy wallet address");
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
      <div className="mx-auto flex max-w-full items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-2.5">
          {onOpenMobileNav && (
            <Button
              variant="ghost"
              size="icon"
              className="min-h-11 min-w-11 lg:hidden"
              onClick={onOpenMobileNav}
              aria-label="Open navigation menu"
            >
              <Menu className="size-4" />
            </Button>
          )}

          {showSidebarToggle && onToggleSidebar && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="hidden lg:inline-flex"
              onClick={onToggleSidebar}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </Button>
          )}

          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <ShieldCheck className="size-4" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-foreground sm:text-lg">TrustChain</span>
              {workspaceMeta && (
                <span
                  className={cn(
                    "hidden rounded-md border px-2 py-0.5 text-[11px] font-medium md:inline-flex",
                    workspaceMeta.badgeTone
                  )}
                >
                  {workspaceMeta.label}
                </span>
              )}
              {isMockMode && <DemoBadge label="Demo" className="hidden sm:inline-flex" />}
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {onOpenCommandPalette && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenCommandPalette}
              className="hidden gap-2 text-muted-foreground md:inline-flex"
              title={`Search & Command Palette (${shortcut})`}
            >
              <Search className="size-3.5" aria-hidden="true" />
              <span>Search</span>
              <kbd
                aria-hidden="true"
                className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              >
                {shortcut}
              </kbd>
            </Button>
          )}

          {error && (
            <span className="hidden max-w-[200px] truncate text-xs text-danger-foreground xl:inline" title={error}>
              {error}
            </span>
          )}

          <NetworkBadge
            chainId={chainId}
            isWrongNetwork={isWrongNetwork}
            onSwitchNetwork={switchNetwork}
            className="hidden sm:inline-flex"
          />

          <ZeroTrustIndicator isAuthenticated={isAuthenticated} />
          <NotificationCenter isAuthenticated={isAuthenticated} />
          <ThemeToggle />

          {isAuthenticated && address ? (
            <div className="flex items-center gap-2">
              {identity && <RoleBadge role={identity.role} className="hidden md:inline-flex" />}

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-10 gap-1.5 border-accent-border bg-accent-bg font-mono text-xs text-accent-foreground sm:min-h-8"
                    />
                  }
                >
                  <Wallet className="size-3.5" aria-hidden="true" />
                  <span>{shortenHex(address)}</span>
                  <ChevronDown className="size-3 opacity-70" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="space-y-1">
                      <p className="text-xs font-medium text-foreground">
                        {workspaceMeta ? workspaceMeta.label : "Connected Wallet"}
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">{address}</p>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={copyAddress}>
                      <Copy className="size-4" />
                      <span>{copied ? "Copied!" : "Copy wallet address"}</span>
                    </DropdownMenuItem>
                    {identity?.status === "Active" && identity?.role === "user" && (
                      <>
                        <DropdownMenuItem onClick={() => navigate("/profile")}>
                          <User className="size-4" />
                          <span>Profile &amp; Security</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate("/activity")}>
                          <Activity className="size-4" />
                          <span>My Activity</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate("/approvals")}>
                          <UserCheck className="size-4" />
                          <span>Approvals</span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuGroup>

                  {hasMultipleRoles && identity && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Switch Held Role</DropdownMenuLabel>
                        {identity.roles.map((r) => (
                          <DropdownMenuItem
                            key={r}
                            onClick={() => {
                              setActiveRoleOverride(r);
                              navigate(WORKSPACE_META[r].home);
                            }}
                          >
                            <ArrowLeftRight className="size-4" />
                            <span>
                              {WORKSPACE_META[r].label} {r === identity.role ? "(active)" : ""}
                            </span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    </>
                  )}

                  {isMockMode && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Switch Demo Persona</DropdownMenuLabel>
                        {Object.entries(MOCK_WALLET_PRESETS).map(([wallet, preset]) => (
                          <DropdownMenuItem key={wallet} onClick={() => connectDemoWallet(wallet)}>
                            <span className="truncate text-xs">
                              {preset.label} ({preset.role})
                            </span>
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuGroup>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={signOut}>
                    <LogOut className="size-4" />
                    <span>Sign out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button variant="outline" size="sm" onClick={signOut} className="hidden sm:inline-flex">
                Sign out
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button size="sm" onClick={() => connectAndSignIn()} disabled={isConnecting} className="min-h-10 sm:min-h-8">
                <Wallet className="size-3.5" aria-hidden="true" />
                {isConnecting ? "Connecting..." : "Connect Wallet"}
              </Button>
              {discoveredWallets.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="outline" size="icon-sm" aria-label="Choose wallet provider" />}
                  >
                    <ChevronDown className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Detected EIP-6963 Wallets</DropdownMenuLabel>
                      {discoveredWallets.map((w) => (
                        <DropdownMenuItem
                          key={w.uuid}
                          onClick={() => connectWithProvider(w.provider)}
                        >
                          {w.icon && (
                            <img src={w.icon} alt="" className="size-4 rounded-sm" />
                          )}
                          <span className="truncate text-xs">{w.name}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {isMockMode && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="outline" size="icon-sm" aria-label="Choose demo role" />}
                  >
                    <ChevronDown className="size-3.5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>Sign in as Demo Role</DropdownMenuLabel>
                      {Object.entries(MOCK_WALLET_PRESETS).map(([wallet, preset]) => (
                        <DropdownMenuItem key={wallet} onClick={() => connectDemoWallet(wallet)}>
                          <span className="text-xs">{preset.label}</span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </div>
      </div>

      {isWrongNetwork && (
        <div
          role="alert"
          className="border-t border-danger-border bg-danger-bg px-6 py-2.5 text-sm text-danger-foreground"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <span>
              Wrong network detected (Chain ID {chainId}). Please switch to the right network (Chain ID{" "}
              {EXPECTED_CHAIN_ID}).
            </span>
            <Button size="sm" variant="outline" onClick={switchNetwork} className="bg-card text-foreground">
              Switch network
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
