import { Activity, Cpu, Database, HardDrive, ShieldCheck } from "lucide-react";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { IS_DEMO_MODE } from "@/api/client";
import { errMsg } from "@/hooks/useIdentity";
import { useAuditAnalyticsQuery, useHealthQuery, useStatsQuery } from "@/hooks/useQueries";
import { formatDateTime, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { ErrorState } from "@/components/shared/ErrorState";
import { StatGridSkeleton } from "@/components/shared/SkeletonSet";

const TIER_COLORS: Record<string, string> = {
  Normal: "var(--info)",
  Sensitive: "var(--warning)",
  Critical: "var(--danger)",
};

export function AdminHealthPage() {
  const healthQuery = useHealthQuery(true);
  const statsQuery = useStatsQuery();
  const analyticsQuery = useAuditAnalyticsQuery(true);

  const health = healthQuery.data;
  const stats = statsQuery.data;
  const analytics = analyticsQuery.data;

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="System Health & Telemetry"
        description="Monitor database connectivity, Hardhat/RPC node block height, event indexer lag, and system-wide metrics."
        breadcrumbs={[
          { label: "Admin Console", to: "/admin" },
          { label: "System Health" },
        ]}
        isDemo={IS_DEMO_MODE}
        actions={
          health ? (
            <StatusPill
              status={health.status === "ok" ? "Verified" : health.status === "degraded" ? "Pending" : "Denied"}
              label={`System ${health.status.toUpperCase()}`}
            />
          ) : null
        }
      />

      {healthQuery.isLoading ? (
        <StatGridSkeleton count={4} />
      ) : healthQuery.error ? (
        <ErrorState message={errMsg(healthQuery.error)} onRetry={() => healthQuery.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Database"
            value={health?.database.status ?? "unknown"}
            hint="MongoDB connection"
            icon={<Database className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
          <StatCard
            label="RPC / Chain Node"
            value={health?.chain.status ?? "unknown"}
            hint={
              health?.chain.blockNumber !== undefined
                ? `Block #${formatNumber(health.chain.blockNumber)}`
                : "Awaiting RPC"
            }
            icon={<HardDrive className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
          <StatCard
            label="Indexer Lag"
            value={`${health?.indexerLagBlocks ?? 0} blk`}
            hint={health?.timestamp ? `Checked ${formatDateTime(health.timestamp)}` : "Live polling"}
            icon={<Activity className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
          <StatCard
            label="API Latency"
            value={health?.apiLatencyMs !== undefined ? `${health.apiLatencyMs} ms` : "—"}
            hint="Backend roundtrip"
            icon={<Cpu className="size-4" />}
            isDemo={IS_DEMO_MODE}
          />
        </div>
      )}

      {/* System Totals + Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="tc-card space-y-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            <div>
              <h2 className="tc-section-title">On-chain Totals</h2>
              <p className="text-xs text-muted-foreground">Cumulative figures from contracts and indexer.</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-border bg-secondary/30 p-3">
              <dt className="text-xs text-muted-foreground">Active Identities</dt>
              <dd className="mt-1 text-xl font-semibold text-foreground tc-tabular">
                {formatNumber(stats?.activeIdentities ?? analytics?.kpis.activeUsers ?? 0)}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-secondary/30 p-3">
              <dt className="text-xs text-muted-foreground">Credentials Issued</dt>
              <dd className="mt-1 text-xl font-semibold text-foreground tc-tabular">
                {formatNumber(stats?.credentialsIssued ?? analytics?.kpis.totalCredentials ?? 0)}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-secondary/30 p-3">
              <dt className="text-xs text-muted-foreground">Resources Protected</dt>
              <dd className="mt-1 text-xl font-semibold text-foreground tc-tabular">
                {formatNumber(stats?.resourcesProtected ?? 0)}
              </dd>
            </div>
            <div className="rounded-xl border border-border bg-secondary/30 p-3">
              <dt className="text-xs text-muted-foreground">Audit Events</dt>
              <dd className="mt-1 text-xl font-semibold text-foreground tc-tabular">
                {formatNumber(stats?.auditEventsAnchored ?? analytics?.kpis.totalAuditEvents ?? 0)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="tc-card space-y-3 lg:col-span-7" aria-label="Access requests by sensitivity tier">
          <div>
            <h2 className="tc-section-title">Access Requests by Sensitivity Tier</h2>
            <p className="text-xs text-muted-foreground">
              Distribution of Normal, Sensitive, and Critical resource requests evaluated by Zero Trust rules.
            </p>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height={208} minWidth={0}>
              <BarChart data={analytics?.accessByTier ?? []} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <XAxis dataKey="tier" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "0.75rem",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {(analytics?.accessByTier ?? []).map((entry) => (
                    <Cell key={entry.tier} fill={TIER_COLORS[entry.tier] ?? "var(--primary)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
