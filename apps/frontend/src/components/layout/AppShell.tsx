import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { MotionConfig, motion, useReducedMotion } from "motion/react";
import { MoreHorizontal } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useIdentity } from "@/hooks/useIdentity";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { CommandPalette } from "@/components/shared/CommandPalette";
import { StatusPill } from "@/components/shared/StatusPill";
import { Header } from "./Header";
import { getNavGroupsForUser } from "./navigation";
import { cn } from "@/lib/utils";

function SidebarNav({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();
  const { data: identity } = useIdentity();

  const groups = getNavGroupsForUser({
    isAuthenticated,
    status: identity?.status,
    role: identity?.role,
  });

  return (
    <div className="flex h-full flex-col justify-between gap-4 py-4">
      <nav aria-label="Sidebar navigation" className="space-y-5 px-2.5">
        {groups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed && (
              <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.to ||
                  (item.to !== "/" &&
                    item.to !== "/admin" &&
                    item.to !== "/issuer" &&
                    item.to !== "/verifier" &&
                    pathname.startsWith(item.to));
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                        active
                          ? "border border-accent-border bg-accent-bg text-accent-foreground"
                          : "border border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                        collapsed && "justify-center px-2"
                      )}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && isAuthenticated && identity && (
        <div className="mx-3 rounded-xl border border-border bg-secondary/40 p-3 text-xs space-y-1.5">
          <p className="font-medium text-foreground">On-chain Status</p>
          <StatusPill status={identity.status} />
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();
  const { data: identity } = useIdentity();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  const showSidebar = isAuthenticated || pathname.startsWith("/dev");
  const groups = getNavGroupsForUser({
    isAuthenticated,
    status: identity?.status,
    role: identity?.role,
  });
  const allItems = groups.flatMap((g) => g.items);
  const bottomItems = allItems.slice(0, 4);
  const hasMoreItems = allItems.length > 4;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-background text-foreground flex flex-col overflow-x-clip">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Skip to main content
        </a>

        <OfflineBanner />

        <Header
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onOpenMobileNav={showSidebar ? () => setMobileNavOpen(true) : undefined}
          onOpenCommandPalette={() => setCmdOpen(true)}
          showSidebarToggle={showSidebar}
        />

        <div className="flex flex-1">
          {showSidebar && (
            <aside
              className={cn(
                "hidden shrink-0 border-r border-border bg-sidebar transition-[width] duration-200 lg:block",
                sidebarCollapsed ? "w-16" : "w-64"
              )}
            >
              <div className="sticky top-14 h-[calc(100dvh-3.5rem)] overflow-y-auto">
                <SidebarNav collapsed={sidebarCollapsed} />
              </div>
            </aside>
          )}

          <main id="main-content" className={cn("min-w-0 flex-1", showSidebar && "pb-20 lg:pb-0")}>
            {reducedMotion ? (
              <div>{children}</div>
            ) : (
              <motion.div
                key={pathname}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
              >
                {children}
              </motion.div>
            )}
          </main>
        </div>

        {showSidebar && bottomItems.length > 0 && (
          <nav
            aria-label="Mobile bottom navigation"
            className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-card/95 px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
          >
            {bottomItems.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.to ||
                (item.to !== "/" &&
                  item.to !== "/admin" &&
                  item.to !== "/issuer" &&
                  item.to !== "/verifier" &&
                  pathname.startsWith(item.to));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors",
                    active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[76px]">{item.label}</span>
                </Link>
              );
            })}
            {hasMoreItems && (
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                <MoreHorizontal className="size-4" aria-hidden="true" />
                <span>More</span>
              </button>
            )}
          </nav>
        )}

        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="border-b border-border px-4 py-3">
              <SheetTitle>TrustChain Navigation</SheetTitle>
            </SheetHeader>
            <div className="overflow-y-auto">
              <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>

        <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
      </div>
    </MotionConfig>
  );
}
