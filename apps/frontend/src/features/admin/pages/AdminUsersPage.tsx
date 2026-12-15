import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { keccak256, toUtf8Bytes } from "ethers";
import { Ban, CheckCircle2, PauseCircle, RefreshCw, Shield, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import { IS_DEMO_MODE } from "@/api/client";
import type { UserProfile } from "@/api/schemas";
import { syncChainIndex } from "@/api/users";
import { formatChainError, getIdentityContract } from "@/chain/contracts";
import { useAuth } from "@/context/AuthContext";
import { errMsg } from "@/hooks/useIdentity";
import { queryKeys, useAllUsersQuery } from "@/hooks/useQueries";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { StatusPill } from "@/components/shared/StatusPill";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { AddressChip } from "@/components/shared/AddressChip";
import { DataTable } from "@/components/shared/DataTable";
import { StepUpDialog } from "@/components/shared/StepUpDialog";
import { TransactionStepper, type TxStepStage } from "@/components/shared/TransactionStepper";
import { ErrorState } from "@/components/shared/ErrorState";
import { TableSkeleton } from "@/components/shared/SkeletonSet";

type StatusAction = {
  user: UserProfile;
  action: "approve" | "suspend" | "reactivate" | "revoke";
};

const ROLE_OPTIONS = [
  { value: "USER_ROLE", label: "Member (USER_ROLE)" },
  { value: "ISSUER_ROLE", label: "Credential Issuer (ISSUER_ROLE)" },
  { value: "VERIFIER_ROLE", label: "Auditor / Verifier (VERIFIER_ROLE)" },
  { value: "ADMIN_ROLE", label: "Administrator (ADMIN_ROLE)" },
] as const;

export function AdminUsersPage() {
  const qc = useQueryClient();
  const { isWrongNetwork } = useAuth();
  const usersQuery = useAllUsersQuery(true);

  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [stepUpTarget, setStepUpTarget] = useState<StatusAction | null>(null);
  const [roleTarget, setRoleTarget] = useState<UserProfile | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>("ISSUER_ROLE");

  const [txStage, setTxStage] = useState<TxStepStage>("idle");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

  const filteredUsers = useMemo(() => {
    if (statusFilter === "All") return users;
    return users.filter((u) => (u.onChainStatus ?? u.status) === statusFilter || u.status === statusFilter);
  }, [users, statusFilter]);

  const statusMutation = useMutation({
    mutationFn: async ({ user, action }: StatusAction) => {
      if (!user.walletAddress) throw new Error("User has no linked wallet address");
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setTxHash(`0xdemo${action}${user.walletAddress.slice(2, 10)}`);
        setTxStage("done");
        return { user, action };
      }

      setTxStage("wallet");
      const contract = await getIdentityContract(true);
      const tx = await (action === "approve"
        ? contract.approveIdentity(user.walletAddress)
        : action === "suspend"
          ? contract.suspendIdentity(user.walletAddress)
          : action === "reactivate"
            ? contract.reactivateIdentity(user.walletAddress)
            : contract.revokeIdentity(user.walletAddress));
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await syncChainIndex().catch(() => {});
      setTxStage("done");
      return { user, action };
    },
    onSuccess: ({ user, action }) => {
      setStepUpTarget(null);
      toast.success(`Executed ${action} for ${user.name}`);
      qc.invalidateQueries({ queryKey: queryKeys.allUsers });
      qc.invalidateQueries({ queryKey: queryKeys.pendingUsers });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const grantRoleMutation = useMutation({
    mutationFn: async ({ user, roleName }: { user: UserProfile; roleName: string }) => {
      if (!user.walletAddress) throw new Error("User has no linked wallet address");
      setTxError(null);
      setTxHash(null);
      setTxStage("preparing");

      if (IS_DEMO_MODE && typeof window !== "undefined" && !window.ethereum) {
        setTxStage("wallet");
        await new Promise((r) => setTimeout(r, 350));
        setTxStage("confirming");
        await new Promise((r) => setTimeout(r, 350));
        setTxHash(`0xdemorole${user.walletAddress.slice(2, 10)}`);
        setTxStage("done");
        return { user, roleName };
      }

      setTxStage("wallet");
      const contract = await getIdentityContract(true);
      const tx = await contract.grantIdentityRole(user.walletAddress, keccak256(toUtf8Bytes(roleName)));
      setTxHash(tx.hash ?? null);
      setTxStage("confirming");
      await tx.wait();
      await syncChainIndex().catch(() => {});
      setTxStage("done");
      return { user, roleName };
    },
    onSuccess: ({ user, roleName }) => {
      setRoleTarget(null);
      toast.success(`Granted ${roleName} to ${user.name}`);
      qc.invalidateQueries({ queryKey: queryKeys.allUsers });
    },
    onError: (err) => {
      const msg = formatChainError(err) || errMsg(err);
      setTxStage("error");
      setTxError(msg);
      toast.error(msg);
    },
  });

  const columns: LegacyColumnDef<UserProfile, unknown>[] = useMemo(
    () => [
      {
        accessorKey: "name",
        header: "Identity",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <p className="font-medium text-foreground">{row.original.name}</p>
            <p className="text-xs text-muted-foreground">{row.original.department ?? "General"}</p>
          </div>
        ),
      },
      {
        accessorKey: "walletAddress",
        header: "Wallet",
        cell: ({ row }) =>
          row.original.walletAddress ? (
            <AddressChip address={row.original.walletAddress} />
          ) : (
            <span className="text-xs text-muted-foreground">Unbound</span>
          ),
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ row }) => <RoleBadge role={row.original.role ?? "user"} />,
      },
      {
        accessorKey: "status",
        header: "On-chain Status",
        cell: ({ row }) => (
          <StatusPill status={row.original.onChainStatus ?? (row.original.status === "PendingApproval" ? "Pending" : row.original.status)} />
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Joined",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tc-tabular">
            {row.original.createdAt ? formatDate(row.original.createdAt) : "—"}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Lifecycle Actions",
        cell: ({ row }) => {
          const u = row.original;
          const st = u.onChainStatus ?? (u.status === "PendingApproval" ? "Pending" : u.status);
          if (!u.walletAddress) return null;
          return (
            <div className="flex flex-wrap items-center gap-1.5">
              {st === "Pending" && (
                <Button
                  size="xs"
                  disabled={isWrongNetwork}
                  onClick={() => statusMutation.mutate({ user: u, action: "approve" })}
                >
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                  Approve
                </Button>
              )}
              {st === "Active" && (
                <>
                  <Button size="xs" variant="outline" disabled={isWrongNetwork} onClick={() => setRoleTarget(u)}>
                    <Shield className="size-3" aria-hidden="true" />
                    Grant role
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={isWrongNetwork}
                    onClick={() => setStepUpTarget({ user: u, action: "suspend" })}
                  >
                    <PauseCircle className="size-3" aria-hidden="true" />
                    Suspend
                  </Button>
                </>
              )}
              {st === "Suspended" && (
                <Button
                  size="xs"
                  variant="outline"
                  disabled={isWrongNetwork}
                  onClick={() => setStepUpTarget({ user: u, action: "reactivate" })}
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  Reactivate
                </Button>
              )}
              {st !== "Revoked" && (
                <Button
                  size="xs"
                  variant="destructive"
                  disabled={isWrongNetwork}
                  onClick={() => setStepUpTarget({ user: u, action: "revoke" })}
                >
                  <Ban className="size-3" aria-hidden="true" />
                  Revoke
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [isWrongNetwork, statusMutation]
  );

  const activeCount = users.filter((u) => (u.onChainStatus ?? u.status) === "Active").length;
  const suspendedCount = users.filter((u) => (u.onChainStatus ?? u.status) === "Suspended").length;

  return (
    <div className="tc-page space-y-6">
      <PageHeader
        title="Users & Roles"
        description="Inspect all decentralized identities, assign on-chain roles, and manage identity lifecycle state transitions."
        breadcrumbs={[
          { label: "Admin Console", to: "/admin" },
          { label: "Users & Roles" },
        ]}
        isDemo={IS_DEMO_MODE}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total Registered" value={users.length} icon={<Users className="size-4" />} isDemo={IS_DEMO_MODE} />
        <StatCard label="Active Identities" value={activeCount} icon={<UserCheck className="size-4" />} isDemo={IS_DEMO_MODE} />
        <StatCard label="Suspended" value={suspendedCount} icon={<PauseCircle className="size-4" />} isDemo={IS_DEMO_MODE} />
      </div>

      {txStage !== "idle" && <TransactionStepper stage={txStage} txHash={txHash} error={txError} />}

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter users by status">
        {(["All", "Active", "Pending", "Suspended", "Revoked"] as const).map((st) => (
          <Button
            key={st}
            size="xs"
            variant={statusFilter === st ? "default" : "outline"}
            onClick={() => setStatusFilter(st)}
          >
            {st}
          </Button>
        ))}
      </div>

      {usersQuery.isLoading ? (
        <TableSkeleton rows={6} />
      ) : usersQuery.error ? (
        <ErrorState message={errMsg(usersQuery.error)} onRetry={() => usersQuery.refetch()} />
      ) : (
        <DataTable
          data={filteredUsers}
          columns={columns}
          searchPlaceholder="Filter by name, department, role, or wallet…"
          exportFilename="trustchain-identities"
          emptyTitle="No matching identities"
          emptyDescription="Clear filters or wait for new onboarding applicants."
          renderMobileCard={(u) => {
            const st = u.onChainStatus ?? (u.status === "PendingApproval" ? "Pending" : u.status);
            return (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">{u.name}</p>
                    <p className="text-muted-foreground">{u.department ?? "General"}</p>
                  </div>
                  <StatusPill status={st} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {u.walletAddress && <AddressChip address={u.walletAddress} />}
                  <RoleBadge role={u.role ?? "user"} />
                </div>
              </div>
            );
          }}
        />
      )}

      {/* Grant Role Modal */}
      <Dialog open={Boolean(roleTarget)} onOpenChange={(open) => !open && setRoleTarget(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Grant On-chain Role</DialogTitle>
            <DialogDescription>
              Assign an IdentityContract role to <strong>{roleTarget?.name}</strong> via your Admin wallet.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {roleTarget?.walletAddress && <AddressChip address={roleTarget.walletAddress} />}
            <div className="space-y-1.5">
              <label htmlFor="grant-role-select" className="text-xs font-medium text-foreground">
                Target Role
              </label>
              <select
                id="grant-role-select"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={grantRoleMutation.isPending}
              onClick={() => roleTarget && grantRoleMutation.mutate({ user: roleTarget, roleName: selectedRole })}
            >
              {grantRoleMutation.isPending ? "Signing…" : "Grant Role On-chain"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Step-up for Suspend / Reactivate / Revoke */}
      <StepUpDialog
        open={Boolean(stepUpTarget)}
        onOpenChange={(open) => !open && setStepUpTarget(null)}
        actionTitle={
          stepUpTarget ? `${stepUpTarget.action} identity (${stepUpTarget.user.name})` : "Identity change"
        }
        reason="Changing an identity's active state affects all Zero Trust access decisions immediately on-chain."
        riskNote={
          stepUpTarget?.action === "revoke"
            ? "Revocation is permanent and irreversible in IdentityContract."
            : "This state change can be reversed later by an active Admin."
        }
        isPending={statusMutation.isPending}
        error={txError}
        onConfirmSignature={() => stepUpTarget && statusMutation.mutate(stepUpTarget)}
      />
    </div>
  );
}
