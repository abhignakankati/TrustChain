import {
  Activity,
  Award,
  Cpu,
  Eye,
  FileBadge2,
  FileCheck2,
  History,
  Home,
  KeyRound,
  LayoutDashboard,
  Palette,
  ScrollText,
  Shield,
  ShieldAlert,
  User,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { IdentityStatus, Role } from "@/api/schemas";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const WORKSPACE_META: Record<Role, { label: string; home: string; badgeTone: string }> = {
  admin: {
    label: "Admin console",
    home: "/admin",
    badgeTone: "border-warning-border bg-warning-bg text-warning-foreground",
  },
  issuer: {
    label: "Issuer studio",
    home: "/issuer",
    badgeTone: "border-info-border bg-info-bg text-info-foreground",
  },
  verifier: {
    label: "Verifier desk",
    home: "/verifier",
    badgeTone: "border-neutral-border bg-neutral-bg text-neutral-foreground",
  },
  user: {
    label: "Member workspace",
    home: "/dashboard",
    badgeTone: "border-accent-border bg-accent-bg text-accent-foreground",
  },
};

export function getHomeRouteForIdentity(role?: Role, status?: IdentityStatus): string {
  if (role === "admin") return "/admin";
  switch (status) {
    case "None":
      return "/register";
    case "Pending":
      return "/pending";
    case "Suspended":
    case "Revoked":
      return "/blocked";
    case "Active":
      return WORKSPACE_META[role ?? "user"].home;
    default:
      return "/";
  }
}

/**
 * Returns strictly separated navigation groups per role/status.
 * Admin, issuer, verifier, and user workspaces never share navigation items.
 */
export function getNavGroupsForUser({
  isAuthenticated,
  status,
  role,
}: {
  isAuthenticated: boolean;
  status?: IdentityStatus;
  role?: Role;
}): NavGroup[] {
  const devGroup: NavGroup[] = import.meta.env.DEV
    ? [
        {
          label: "Developer",
          items: [{ to: "/dev/components", label: "Component Gallery", icon: Palette }],
        },
      ]
    : [];

  if (!isAuthenticated) {
    return [
      {
        label: "Public",
        items: [
          { to: "/", label: "Overview", icon: Home },
          { to: "/check", label: "Integrity Checker", icon: FileCheck2 },
        ],
      },
      ...devGroup,
    ];
  }

  if (status === "None") {
    if (role === "admin") {
      return [
        {
          label: "Admin Console",
          items: [{ to: "/admin", label: "Activate Admin", icon: Shield }],
        },
        ...devGroup,
      ];
    }
    return [
      {
        label: "Onboarding",
        items: [{ to: "/register", label: "Register Identity", icon: UserCheck }],
      },
      ...devGroup,
    ];
  }

  if (status === "Pending") {
    if (role === "admin") {
      return [
        {
          label: "Admin Console",
          items: [{ to: "/admin", label: "Activate Admin", icon: Shield }],
        },
        ...devGroup,
      ];
    }
    return [
      {
        label: "Onboarding",
        items: [{ to: "/pending", label: "Pending Approval", icon: Activity }],
      },
      ...devGroup,
    ];
  }

  if (status === "Suspended" || status === "Revoked") {
    return [
      {
        label: "Account",
        items: [{ to: "/blocked", label: "Identity Status", icon: ShieldAlert }],
      },
      ...devGroup,
    ];
  }

  switch (role) {
    case "admin":
      return [
        {
          label: "Admin Console",
          items: [
            { to: "/admin", label: "Pending Approvals", icon: Shield },
            { to: "/admin/users", label: "Users & Roles", icon: Users },
            { to: "/admin/access", label: "Access & Resources", icon: KeyRound },
            { to: "/admin/audit", label: "Audit & Integrity", icon: ScrollText },
            { to: "/admin/security", label: "Security & Policy", icon: ShieldAlert },
            { to: "/admin/health", label: "System Health", icon: Cpu },
          ],
        },
        ...devGroup,
      ];
    case "issuer":
      return [
        {
          label: "Issuer Studio",
          items: [
            { to: "/issuer", label: "Issue Credential", icon: Award },
            { to: "/issuer/registry", label: "Issued Registry", icon: FileBadge2 },
          ],
        },
        ...devGroup,
      ];
    case "verifier":
      return [
        {
          label: "Verifier Desk",
          items: [
            { to: "/verifier", label: "Verify Credential", icon: Eye },
            { to: "/verifier/history", label: "Verification History", icon: History },
          ],
        },
        ...devGroup,
      ];
    case "user":
    default:
      return [
        {
          label: "Member Workspace",
          items: [
            { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
            { to: "/credentials", label: "Credentials", icon: FileBadge2 },
            { to: "/access", label: "Resource Access", icon: KeyRound },
            { to: "/approvals", label: "Approvals", icon: UserCheck },
            { to: "/activity", label: "My Activity", icon: Activity },
            { to: "/profile", label: "Profile & Security", icon: User },
          ],
        },
        ...devGroup,
      ];
  }
}
