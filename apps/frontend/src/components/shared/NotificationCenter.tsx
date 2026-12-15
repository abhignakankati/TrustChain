import { Bell, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { useIdentity } from "@/hooks/useIdentity";
import { usePendingApprovalsQuery, usePendingUsersQuery } from "@/hooks/useQueries";

export function NotificationCenter({ isAuthenticated }: { isAuthenticated: boolean }) {
  const { data: identity } = useIdentity();
  const isActiveAdmin = isAuthenticated && identity?.role === "admin" && identity?.status === "Active";
  const isActiveUser = isAuthenticated && identity?.role === "user" && identity?.status === "Active";

  const pendingUsers = usePendingUsersQuery(isActiveAdmin);
  const pendingApprovals = usePendingApprovalsQuery(isActiveUser);

  if (!isAuthenticated) return null;

  const items: Array<{ id: string; title: string; detail: string; to: string; tone: "info" | "warning" }> = [];
  if (identity?.status === "Pending") {
    items.push({
      id: "self-pending",
      title: "Identity awaiting approval",
      detail: "An administrator must activate your wallet on-chain.",
      to: "/pending",
      tone: "warning",
    });
  }
  if ((pendingUsers.data?.length ?? 0) > 0) {
    items.push({
      id: "admin-pending",
      title: `${pendingUsers.data!.length} pending identity registration(s)`,
      detail: "Review and approve wallets in Admin Users.",
      to: "/admin",
      tone: "info",
    });
  }
  if ((pendingApprovals.data?.length ?? 0) > 0) {
    items.push({
      id: "access-approvals",
      title: `${pendingApprovals.data!.length} access request(s) awaiting sign-off`,
      detail: "Resources you govern need your on-chain decision.",
      to: "/approvals",
      tone: "warning",
    });
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="relative"
            aria-label={`Notifications (${items.length})`}
          />
        }
      >
        <Bell className="size-4" />
        {items.length > 0 && (
          <span className="absolute right-1 top-1 flex size-2 rounded-full bg-primary ring-2 ring-card" />
        )}
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Notifications" className="w-80 rounded-2xl p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-foreground">Notifications</p>
            <span className="text-xs text-muted-foreground tc-tabular">{items.length} active</span>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-border py-6 text-center">
              <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
              <p className="text-xs font-medium text-foreground">All caught up</p>
              <p className="text-[11px] text-muted-foreground">No pending actions require your attention.</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/40 p-3 text-xs transition-colors hover:bg-muted"
                  >
                    {item.tone === "warning" ? (
                      <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                    <div className="space-y-0.5">
                      <p className="font-medium text-foreground">{item.title}</p>
                      <p className="text-muted-foreground">{item.detail}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
