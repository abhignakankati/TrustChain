import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import {
  formatChainError,
  getIdentityContract,
  readIdentityOnChain,
} from "@/chain/contracts";
import { recordZeroTrustCheck } from "@/hooks/useZeroTrustChecks";
import { IS_DEMO_MODE } from "@/api/client";
import type { IdentityStatus, Role } from "@/api/schemas";

export type { IdentityStatus, Role };
export { getIdentityContract };

export function errMsg(err: unknown): string {
  return formatChainError(err);
}

/** Reads this wallet's on-chain status and held roles. The contract is the source of truth. */
export function useIdentity() {
  const { address, activeRoleOverride } = useAuth();
  const query = useQuery({
    queryKey: ["identity", address],
    enabled: !!address,
    refetchInterval: 5000,
    queryFn: async () => {
      if (!address) throw new Error("No wallet address");
      try {
        const result = await readIdentityOnChain(address);
        recordZeroTrustCheck({
          timestamp: result.checkedAt,
          address,
          status: result.status,
          role: result.role,
          passed: result.status === "Active",
          latencyMs: result.latencyMs,
          source: result.source,
          detail: `Identity ${result.status} · Roles: ${result.roles.join(", ")}`,
        });
        return { status: result.status, role: result.role, roles: result.roles };
      } catch (error) {
        recordZeroTrustCheck({
          timestamp: Date.now(),
          address,
          status: "Error",
          passed: false,
          latencyMs: 0,
          source: IS_DEMO_MODE ? "mock" : "chain",
          detail: formatChainError(error),
        });
        throw error;
      }
    },
  });

  const rawData = query.data;
  if (!rawData) return query;

  const heldRoles = rawData.roles ?? [rawData.role];
  const resolvedRole =
    activeRoleOverride && heldRoles.includes(activeRoleOverride) ? activeRoleOverride : rawData.role;

  return {
    ...query,
    data: {
      ...rawData,
      role: resolvedRole,
      roles: heldRoles,
    },
  };
}
