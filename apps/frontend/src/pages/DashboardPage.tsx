import { Link } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useIdentity } from "@/hooks/useIdentity";

const BLURB = {
  admin: "Approve registrations, manage access policies, and oversee the system.",
  issuer: "Issue and revoke credentials, and manage your own.",
  verifier: "Verify credentials using shared links.",
  user: "View your credentials, share verification links, and request resource access.",
} as const;

export function DashboardPage() {
  const { address } = useAuth();
  const { data } = useIdentity();
  const tiles = [
    ...(data?.role === "issuer"
      ? [{ to: "/issuer", title: "Issue credentials", text: "Upload a document and issue it on-chain." }]
      : []),
    ...(data?.role === "admin"
      ? [{ to: "/admin", title: "Pending approvals", text: "Review and approve registered identities." }]
      : []),
    { to: "/credentials", title: "My credentials", text: "View yours and create shareable verification links." },
    { to: "/access", title: "Resource access", text: "Request access, handle approvals, and enforce RBAC/ABAC." },
  ];

  return (
    <div className="tc-page space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your live on-chain identity summary and workspace.</p>
      </div>

      <div className="rounded-xl border border-accent-border bg-accent-bg p-6 shadow-xs">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Signed in as</p>
        <p className="mt-1 break-all font-mono text-sm text-foreground">{address}</p>
        {data && (
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded-md bg-primary px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide text-primary-foreground">
              {data.role}
            </span>
            <span className="rounded-md border border-accent-border bg-card px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
              {data.status}
            </span>
            <span className="text-muted-foreground">{BLURB[data.role]}</span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="tc-card group transition-all hover:border-primary/60 hover:shadow-sm"
          >
            <p className="font-semibold text-foreground group-hover:text-primary">{t.title} →</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t.text}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
