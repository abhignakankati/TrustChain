import { Award, Eye, Shield, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Role } from "@/api/schemas";

const ROLE_CONFIG: Record<Role, { label: string; icon: typeof Shield; classes: string }> = {
  admin: {
    label: "Admin",
    icon: Shield,
    classes: "border-accent-border bg-accent-bg text-accent-foreground",
  },
  issuer: {
    label: "Issuer",
    icon: Award,
    classes: "border-info-border bg-info-bg text-info-foreground",
  },
  verifier: {
    label: "Verifier",
    icon: Eye,
    classes: "border-warning-border bg-warning-bg text-warning-foreground",
  },
  user: {
    label: "Member",
    icon: User,
    classes: "border-neutral-border bg-neutral-bg text-neutral-foreground",
  },
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const cfg = ROLE_CONFIG[role] ?? ROLE_CONFIG.user;
  const Icon = cfg.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        cfg.classes,
        className
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
