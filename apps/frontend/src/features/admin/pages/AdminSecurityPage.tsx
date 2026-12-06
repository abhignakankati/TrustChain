import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Save, ShieldAlert, Sliders } from "lucide-react";
import { toast } from "sonner";
import { updatePolicyConfig } from "@/api/audit";
import { IS_DEMO_MODE } from "@/api/client";
import type { PolicyConfig } from "@/api/schemas";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, usePolicyConfigQuery, useSecurityEventsQuery } from "@/hooks/useQueries";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { AddressChip } from "@/components/shared/AddressChip";
import { RiskGauge } from "@/components/shared/RiskGauge";
import { StepUpDialog } from "@/components/shared/StepUpDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton } from "@/components/shared/SkeletonSet";

const SEVERITY_PILL: Record<string, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export function AdminSecurityPage() {
  const qc = useQueryClient();
  const eventsQuery = useSecurityEventsQuery(true);
  const policyQuery = usePolicyConfigQuery(true);

  const [severityFilter, setSeverityFilter] = useState<string>("All");
  const [draft, setDraft] = useState<PolicyConfig | null>(null);
  const [previewScore, setPreviewScore] = useState(48);
  const [stepUpOpen, setStepUpOpen] = useState(false);

  useEffect(() => {
    if (policyQuery.data && !draft) {
      setDraft(policyQuery.data);
    }
  }, [policyQuery.data, draft]);

  const events = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);
  const filteredEvents = useMemo(() => {
    if (severityFilter === "All") return events;
    return events.filter((e) => e.severity === severityFilter);
  }, [events, severityFilter]);

  const savePolicy = useMutation({
    mutationFn: (cfg: PolicyConfig) => updatePolicyConfig(cfg),
    onSuccess: (saved) => {
      setDraft(saved);
      setStepUpOpen(false);
      toast.success("Zero Trust policy thresholds saved");
      qc.invalidateQueries({ queryKey: queryKeys.policyConfig });
    },
    onError: (err) => toast.error(errMsg(err)),
  });

  const activeDraft: PolicyConfig = draft ??
    policyQuery.data ?? {
      allowMaxScore: 35,
      stepUpMaxScore: 70,
      requireStepUpForSensitive: true,
      requireStepUpForCritical: true,
      requireStepUpForRevocation: true,
      maxSessionHours: 24,
    };

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Security & Policy Engine"
        description="Monitor Zero Trust security alerts and calibrate adaptive risk scoring and step-up authentication thresholds."
        breadcrumbs={[
          { label: "Admin Console", to: "/admin" },
          { label: "Security & Policy" },
        ]}
        isDemo={IS_DEMO_MODE}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Zero Trust Policy Editor */}
        <section className="tc-card space-y-5 lg:col-span-6">
          <div className="flex items-center gap-2">
            <Sliders className="size-4 text-primary" aria-hidden="true" />
            <div>
              <h2 className="tc-section-title">Zero Trust Policy Thresholds</h2>
              <p className="text-xs text-muted-foreground">
                Determines whether requests auto-allow, trigger step-up signing, or deny access.
              </p>
            </div>
          </div>

          {policyQuery.isLoading ? (
            <CardListSkeleton count={2} />
          ) : policyQuery.error ? (
            <ErrorState message={errMsg(policyQuery.error)} onRetry={() => policyQuery.refetch()} />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor="allow-max" className="text-xs font-medium text-foreground">
                    Allow Max Score
                  </label>
                  <input
                    id="allow-max"
                    type="number"
                    min={0}
                    max={activeDraft.stepUpMaxScore}
                    value={activeDraft.allowMaxScore}
                    onChange={(e) =>
                      setDraft({
                        ...activeDraft,
                        allowMaxScore: Math.min(Number(e.target.value) || 0, activeDraft.stepUpMaxScore),
                      })
                    }
                    className="tc-input tc-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="stepup-max" className="text-xs font-medium text-foreground">
                    Step-up Max Score
                  </label>
                  <input
                    id="stepup-max"
                    type="number"
                    min={activeDraft.allowMaxScore}
                    max={100}
                    value={activeDraft.stepUpMaxScore}
                    onChange={(e) =>
                      setDraft({
                        ...activeDraft,
                        stepUpMaxScore: Math.max(Number(e.target.value) || 0, activeDraft.allowMaxScore),
                      })
                    }
                    className="tc-input tc-tabular"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="max-session-hours" className="text-xs font-medium text-foreground">
                    Max Session (hrs)
                  </label>
                  <input
                    id="max-session-hours"
                    type="number"
                    min={1}
                    max={720}
                    value={activeDraft.maxSessionHours}
                    onChange={(e) =>
                      setDraft({ ...activeDraft, maxSessionHours: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="tc-input tc-tabular"
                  />
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-border bg-secondary/30 p-4 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="sw-sensitive" className="font-medium text-foreground">
                    Require step-up for Sensitive resources
                  </label>
                  <Switch
                    id="sw-sensitive"
                    checked={activeDraft.requireStepUpForSensitive}
                    onCheckedChange={(v) => setDraft({ ...activeDraft, requireStepUpForSensitive: v })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="sw-critical" className="font-medium text-foreground">
                    Require step-up for Critical resources
                  </label>
                  <Switch
                    id="sw-critical"
                    checked={activeDraft.requireStepUpForCritical}
                    onCheckedChange={(v) => setDraft({ ...activeDraft, requireStepUpForCritical: v })}
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="sw-revoke" className="font-medium text-foreground">
                    Require step-up before identity/grant revocation
                  </label>
                  <Switch
                    id="sw-revoke"
                    checked={activeDraft.requireStepUpForRevocation}
                    onCheckedChange={(v) => setDraft({ ...activeDraft, requireStepUpForRevocation: v })}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label htmlFor="policy-preview-score" className="font-medium text-foreground">
                    Threshold Simulator (Test Score: {previewScore})
                  </label>
                  <input
                    id="policy-preview-score"
                    type="range"
                    min={0}
                    max={100}
                    value={previewScore}
                    onChange={(e) => setPreviewScore(Number(e.target.value))}
                    className="w-36 accent-primary"
                  />
                </div>
                <RiskGauge
                  score={previewScore}
                  allowMax={activeDraft.allowMaxScore}
                  stepUpMax={activeDraft.stepUpMaxScore}
                  signals={[
                    `0–${activeDraft.allowMaxScore}: Auto-Allow`,
                    `${activeDraft.allowMaxScore + 1}–${activeDraft.stepUpMaxScore}: Step-up signature`,
                    `${activeDraft.stepUpMaxScore + 1}–100: Deny access`,
                  ]}
                />
              </div>

              <Button onClick={() => setStepUpOpen(true)} disabled={savePolicy.isPending}>
                <Save className="size-4" aria-hidden="true" />
                Save Zero Trust Policy
              </Button>
            </div>
          )}
        </section>

        {/* Security Events Feed */}
        <section className="tc-card space-y-4 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="size-4 text-primary" aria-hidden="true" />
              <div>
                <h2 className="tc-section-title">Security Events Feed</h2>
                <p className="text-xs text-muted-foreground">
                  Denials, failed SIWE nonces, step-up triggers, and revocations.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter security events by severity">
            {(["All", "low", "medium", "high", "critical"] as const).map((sev) => (
              <Button
                key={sev}
                size="xs"
                variant={severityFilter === sev ? "default" : "outline"}
                onClick={() => setSeverityFilter(sev)}
              >
                {sev === "All" ? "All" : sev.charAt(0).toUpperCase() + sev.slice(1)}
              </Button>
            ))}
          </div>

          {eventsQuery.isLoading ? (
            <CardListSkeleton count={3} />
          ) : eventsQuery.error ? (
            <ErrorState message={errMsg(eventsQuery.error)} onRetry={() => eventsQuery.refetch()} />
          ) : filteredEvents.length === 0 ? (
            <EmptyState
              icon={<AlertTriangle className="size-5" />}
              title="No matching security events"
              description="Security alerts logged by the authentication and Zero Trust middleware appear here."
            />
          ) : (
            <ul className="space-y-2.5">
              {filteredEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="space-y-2 rounded-xl border border-border bg-secondary/30 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusPill status={SEVERITY_PILL[ev.severity] ?? "Medium"} />
                    <span className="font-mono text-[11px] text-muted-foreground">{ev.type}</span>
                  </div>
                  <p className="font-medium text-foreground">{ev.summary}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                    <AddressChip address={ev.actor} />
                    <span className="tc-tabular">{formatDateTime(ev.timestamp)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <StepUpDialog
        open={stepUpOpen}
        onOpenChange={setStepUpOpen}
        actionTitle="Update Zero Trust Policy Thresholds"
        reason="Modifying organization-wide risk thresholds changes when step-up signatures and denials apply."
        riskNote={`Allow ≤ ${activeDraft.allowMaxScore}, Step-up ≤ ${activeDraft.stepUpMaxScore}, Session ≤ ${activeDraft.maxSessionHours}h`}
        isPending={savePolicy.isPending}
        onConfirmSignature={() => savePolicy.mutate(activeDraft)}
      />
    </div>
  );
}
