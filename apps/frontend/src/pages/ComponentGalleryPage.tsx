import { useState } from "react";
import { ShieldCheck, KeyRound, FileBadge2, Users } from "lucide-react";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatusPill } from "@/components/shared/StatusPill";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { NetworkBadge } from "@/components/shared/NetworkBadge";
import { DemoBadge } from "@/components/shared/DemoBadge";
import { AddressChip } from "@/components/shared/AddressChip";
import { HashChip } from "@/components/shared/HashChip";
import { StatCard } from "@/components/shared/StatCard";
import { ChartCard } from "@/components/shared/ChartCard";
import { DataTable } from "@/components/shared/DataTable";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CardListSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/shared/SkeletonSet";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { StepUpDialog } from "@/components/shared/StepUpDialog";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { Countdown, ExpiryRing } from "@/components/shared/CountdownRing";
import { RiskGauge } from "@/components/shared/RiskGauge";
import { MerkleTreeView } from "@/components/shared/MerkleTreeView";
import { HashChainView } from "@/components/shared/HashChainView";
import { QRCodeCard } from "@/components/shared/QRCodeCard";
import { FileDropzone } from "@/components/shared/FileDropzone";
import { SEED_AUDIT_LOGS, SEED_CREDENTIALS, SEED_INTEGRITY_BATCHES } from "@/mocks/seed";
import type { AuditLogEntry } from "@/api/schemas";

const AUDIT_COLUMNS: LegacyColumnDef<AuditLogEntry, unknown>[] = [
  { accessorKey: "blockNumber", header: "Block" },
  { accessorKey: "contractName", header: "Contract" },
  { accessorKey: "eventName", header: "Event" },
  {
    accessorKey: "actor",
    header: "Actor",
    cell: ({ row }) => (row.original.actor ? <AddressChip address={row.original.actor} /> : "—"),
  },
  {
    accessorKey: "transactionHash",
    header: "Transaction",
    cell: ({ row }) => <HashChip hash={row.original.transactionHash} />,
  },
];

export function ComponentGalleryPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [txStage, setTxStage] = useState<TxStepStage>("wallet");
  const [riskScore, setRiskScore] = useState(42);
  const [file, setFile] = useState<File | null>(null);
  const [batches, setBatches] = useState(SEED_INTEGRITY_BATCHES);
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const soonExpiry = new Date(Date.now() + 9 * 60_000).toISOString();
  const normalExpiry = new Date(Date.now() + 14 * 3600_000).toISOString();
  const pastIssued = new Date(Date.now() - 10 * 3600_000).toISOString();

  const runHashCheckDemo = () => {
    setCheckingId(batches[2].batchId);
    setTimeout(() => {
      setBatches((prev) => prev.map((b) => ({ ...b, status: "Verified" })));
      setCheckingId(null);
      toast.success("All hash-chain batches verified");
    }, 500);
  };

  return (
    <div className="tc-page space-y-8">
      <PageHeader
        title="Component Gallery"
        description="Interactive catalog of TrustChain foundation primitives, design tokens, and Zero Trust visuals (dev only)."
        breadcrumbs={[{ label: "Developer", to: "/" }, { label: "Components" }]}
        isDemo
        actions={
          <Button size="sm" onClick={() => toast.success("Toast notification system ready")}>
            Trigger Toast
          </Button>
        }
      />

      <Tabs defaultValue="primitives">
        <TabsList>
          <TabsTrigger value="primitives">Tokens & Badges</TabsTrigger>
          <TabsTrigger value="visuals">Interactive Visuals</TabsTrigger>
          <TabsTrigger value="tables">Data & States</TabsTrigger>
        </TabsList>

        <TabsContent value="primitives" className="mt-6 space-y-6">
          <section className="tc-card space-y-4">
            <h2 className="tc-section-title">Status Pills & Role Badges</h2>
            <div className="flex flex-wrap gap-2">
              <StatusPill status="None" />
              <StatusPill status="Pending" />
              <StatusPill status="Active" />
              <StatusPill status="Suspended" />
              <StatusPill status="Revoked" />
              <StatusPill status="Expiring" />
              <StatusPill status="Expired" />
              <StatusPill status="Granted" />
              <StatusPill status="Denied" />
              <StatusPill status="Normal" />
              <StatusPill status="Sensitive" />
              <StatusPill status="Critical" />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <RoleBadge role="admin" />
              <RoleBadge role="issuer" />
              <RoleBadge role="verifier" />
              <RoleBadge role="user" />
              <NetworkBadge chainId={31337} isWrongNetwork={false} />
              <NetworkBadge chainId={1} isWrongNetwork onSwitchNetwork={() => toast.info("Switch network clicked")} />
              <DemoBadge />
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <AddressChip address="0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266" label="Wallet" />
              <HashChip
                hash="0x3f79bb7b435b05321651daefd374cdc681dc06faa65e374e38337b88ca046dea"
                label="SHA-256"
              />
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Active Identities"
              value={42}
              hint="+6 this week"
              icon={<Users className="size-4" />}
              sparkline={[18, 22, 25, 29, 34, 38, 42]}
              isDemo
            />
            <StatCard
              label="Credentials Issued"
              value={128}
              hint="3 expiring soon"
              icon={<FileBadge2 className="size-4" />}
              sparkline={[70, 82, 95, 101, 114, 121, 128]}
              isDemo
            />
            <StatCard
              label="Protected Resources"
              value={14}
              hint="3 tiers active"
              icon={<KeyRound className="size-4" />}
              sparkline={[8, 9, 10, 11, 12, 13, 14]}
              isDemo
            />
            <StatCard
              label="Security Posture"
              value="96%"
              hint="All checks passing"
              icon={<ShieldCheck className="size-4" />}
              sparkline={[84, 88, 90, 92, 94, 95, 96]}
              isDemo
            />
          </section>

          <section className="tc-card space-y-4">
            <h2 className="tc-section-title">Dialogs & Transaction Stepper</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmOpen(true)}>
                Open Confirm Dialog
              </Button>
              <Button variant="outline" size="sm" onClick={() => setStepUpOpen(true)}>
                Open Step-Up Dialog
              </Button>
              {(["preparing", "wallet", "confirming", "done", "error"] as TxStepStage[]).map((stage) => (
                <Button
                  key={stage}
                  size="xs"
                  variant={txStage === stage ? "default" : "secondary"}
                  onClick={() => setTxStage(stage)}
                >
                  Stage: {stage}
                </Button>
              ))}
            </div>
            <TransactionStepper
              stage={txStage}
              failedAtStage="confirming"
              txHash={
                txStage === "confirming" || txStage === "done"
                  ? "0x1a2b3c4d5e6f78901234567890abcdef1234567890abcdef1234567890abcdef"
                  : null
              }
              error={txStage === "error" ? "User rejected transaction signature in MetaMask." : null}
              onRetry={() => setTxStage("wallet")}
            />
          </section>
        </TabsContent>

        <TabsContent value="visuals" className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="tc-card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="tc-section-title">Risk Gauge</h2>
                <DemoBadge />
              </div>
              <RiskGauge
                score={riskScore}
                signals={[
                  "Active on-chain identity verified",
                  riskScore > 35 ? "Sensitive resource tier requested" : "Normal resource tier",
                  riskScore > 70 ? "Unusual off-hours request pattern" : "Normal access window",
                ]}
              />
              <label className="tc-label flex items-center justify-between gap-4">
                <span>Simulate risk score: {riskScore}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={riskScore}
                  onChange={(e) => setRiskScore(Number(e.target.value))}
                  className="w-48 accent-primary"
                />
              </label>
            </section>

            <section className="tc-card space-y-4">
              <h2 className="tc-section-title">Just-in-Time Rings & QR Share</h2>
              <div className="flex flex-wrap items-center gap-6">
                <ExpiryRing issuedAt={pastIssued} expiresAt={normalExpiry} label="Healthy grant" />
                <ExpiryRing issuedAt={pastIssued} expiresAt={soonExpiry} label="Expiring (<15m)" />
                <ExpiryRing expiresAt={null} label="Permanent" />
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>Inline countdown:</span>
                <Countdown expiresAt={soonExpiry} />
              </div>
              <QRCodeCard
                value="https://trustchain.demo/verify/demo-valid-token"
                subtitle="Scan from a phone to test public verification"
              />
            </section>
          </div>

          <section className="tc-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="tc-section-title">Merkle Tree Selective Disclosure</h2>
              <DemoBadge />
            </div>
            <MerkleTreeView
              claims={SEED_CREDENTIALS[0].claims ?? []}
              merkleRoot={SEED_CREDENTIALS[0].merkleRoot}
            />
          </section>

          <section className="tc-card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="tc-section-title">Hash-Chain Audit Timeline</h2>
              <div className="flex items-center gap-2">
                <DemoBadge />
                <Button size="sm" onClick={runHashCheckDemo}>
                  Run check
                </Button>
              </div>
            </div>
            <HashChainView batches={batches} checkingId={checkingId} />
          </section>

          <section className="tc-card space-y-3">
            <h2 className="tc-section-title">File Dropzone</h2>
            <FileDropzone
              file={file}
              onFileSelect={setFile}
              privacyNote="Files are hashed locally in your browser via Web Crypto SHA-256 and never leave your device during checks."
            />
          </section>
        </TabsContent>

        <TabsContent value="tables" className="mt-6 space-y-6">
          <ChartCard
            title="Audit Events Table Toggle"
            description="Every chart card offers an accessible data table view."
            isDemo
            tableView={
              <DataTable
                data={SEED_AUDIT_LOGS}
                columns={AUDIT_COLUMNS}
                exportFilename="demo-audit-logs.csv"
                searchPlaceholder="Filter audit events…"
              />
            }
          >
            <DataTable
              data={SEED_AUDIT_LOGS}
              columns={AUDIT_COLUMNS}
              exportFilename="demo-audit-logs.csv"
              searchPlaceholder="Filter audit events…"
              renderMobileCard={(row) => (
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-foreground">{row.eventName}</span>
                    <span className="font-mono text-muted-foreground">Block #{row.blockNumber}</span>
                  </div>
                  <p className="text-muted-foreground">{row.contractName}</p>
                  <HashChip hash={row.transactionHash} />
                </div>
              )}
            />
          </ChartCard>

          <div className="grid gap-4 md:grid-cols-2">
            <EmptyState
              title="No pending approvals"
              description="Requests requiring your signature will appear here automatically."
            />
            <ErrorState
              title="RPC connection degraded"
              message="Could not reach Hardhat node on localhost:8545."
              onRetry={() => toast.info("Retrying RPC probe…")}
            />
          </div>

          <StatGridSkeleton count={4} />
          <CardListSkeleton count={2} />
          <TableSkeleton rows={3} columns={4} />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Revoke verification link?"
        description="External verifiers holding this token will immediately receive Not valid."
        variant="destructive"
        confirmLabel="Revoke link"
        onConfirm={() => {
          setConfirmOpen(false);
          toast.success("Delegation link revoked");
        }}
      />

      <StepUpDialog
        open={stepUpOpen}
        onOpenChange={setStepUpOpen}
        actionTitle="Suspend identity"
        reason="Suspending an active wallet revokes its API access immediately across all Zero Trust endpoints."
        riskNote="Requires ADMIN_ROLE signature on IdentityContract."
        onConfirmSignature={() => {
          setStepUpOpen(false);
          toast.success("Step-up signature confirmed");
        }}
      />
    </div>
  );
}
