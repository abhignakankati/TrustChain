import { useQuery } from "@tanstack/react-query";
import { fetchActiveSessions, fetchSystemHealth } from "@/api/auth";
import { fetchPendingUsers, fetchMyProfile, fetchAllUsers, fetchSystemStats } from "@/api/users";
import { fetchCredentialById, fetchMyCredentials, fetchIssuedCredentials } from "@/api/credentials";
import { fetchAccessRisk, fetchResources, fetchMyAccessRequests, fetchPendingApprovals, fetchActiveGrants } from "@/api/access";
import { fetchMyDelegations, fetchVerificationHistory } from "@/api/delegation";
import {
  fetchAuditAnalytics,
  fetchAuditLogs,
  fetchIntegrityBatches,
  fetchMyActivity,
  fetchPolicyConfig,
  fetchSecurityEvents,
  type AuditLogsQuery,
} from "@/api/audit";

export const queryKeys = {
  identity: (address: string | null) => ["identity", address] as const,
  health: ["health"] as const,
  stats: ["stats"] as const,
  me: ["me"] as const,
  sessions: ["auth", "sessions"] as const,
  pendingUsers: ["pending"] as const,
  allUsers: ["users", "all"] as const,
  myCredentials: ["mine"] as const,
  credentialDetail: (id: string) => ["credential", id] as const,
  myDelegations: (credentialId?: string) => ["delegations", "mine", credentialId ?? "all"] as const,
  verificationHistory: ["delegations", "history"] as const,
  issuedCredentials: ["issued"] as const,
  resources: ["resources"] as const,
  accessRisk: (resourceId: string) => ["access", "risk", resourceId] as const,
  myRequests: ["my-requests"] as const,
  pendingApprovals: ["to-approve"] as const,
  activeGrants: ["active-grants"] as const,
  auditLogs: (params: AuditLogsQuery) => ["audit", "logs", params] as const,
  auditAnalytics: ["audit", "analytics"] as const,
  integrityBatches: ["audit", "integrity"] as const,
  securityEvents: ["audit", "security"] as const,
  policyConfig: ["audit", "policy"] as const,
  myActivity: (params: { limit?: number; skip?: number }) => ["audit", "my-activity", params] as const,
};

export function useHealthQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: fetchSystemHealth,
    enabled,
    staleTime: 10_000,
    refetchInterval: 15_000,
    retry: 1,
  });
}

export function useStatsQuery() {
  return useQuery({
    queryKey: queryKeys.stats,
    queryFn: fetchSystemStats,
    staleTime: 60_000,
    retry: 0,
  });
}

export function useMyProfileQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: fetchMyProfile,
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

export function usePendingUsersQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.pendingUsers,
    queryFn: fetchPendingUsers,
    enabled,
    refetchInterval: 5000,
  });
}

export function useAllUsersQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.allUsers,
    queryFn: fetchAllUsers,
    enabled,
    staleTime: 30_000,
  });
}

export function useMyCredentialsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.myCredentials,
    queryFn: fetchMyCredentials,
    enabled,
    staleTime: 20_000,
  });
}

export function useIssuedCredentialsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.issuedCredentials,
    queryFn: fetchIssuedCredentials,
    enabled,
    staleTime: 20_000,
  });
}

export function useResourcesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.resources,
    queryFn: fetchResources,
    enabled,
    staleTime: 30_000,
  });
}

export function useMyAccessRequestsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.myRequests,
    queryFn: fetchMyAccessRequests,
    enabled,
    refetchInterval: 10_000,
  });
}

export function usePendingApprovalsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.pendingApprovals,
    queryFn: fetchPendingApprovals,
    enabled,
    refetchInterval: 5000,
  });
}

export function useActiveGrantsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.activeGrants,
    queryFn: fetchActiveGrants,
    enabled,
    staleTime: 15_000,
  });
}

export function useAuditLogsQuery(params: AuditLogsQuery = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.auditLogs(params),
    queryFn: () => fetchAuditLogs(params),
    enabled,
    staleTime: 15_000,
  });
}

export function useMyActivityQuery(params: { limit?: number; skip?: number } = {}, enabled = true) {
  return useQuery({
    queryKey: queryKeys.myActivity(params),
    queryFn: () => fetchMyActivity(params),
    enabled,
    staleTime: 15_000,
  });
}

export function useCredentialDetailQuery(credentialId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.credentialDetail(credentialId),
    queryFn: () => fetchCredentialById(credentialId),
    enabled: enabled && Boolean(credentialId),
    staleTime: 20_000,
  });
}

export function useMyDelegationsQuery(credentialId?: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.myDelegations(credentialId),
    queryFn: () => fetchMyDelegations(credentialId),
    enabled,
    staleTime: 15_000,
  });
}

export function useActiveSessionsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.sessions,
    queryFn: fetchActiveSessions,
    enabled,
    staleTime: 20_000,
  });
}

export function useAccessRiskQuery(resourceId: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.accessRisk(resourceId ?? ""),
    queryFn: () => fetchAccessRisk(resourceId!),
    enabled: enabled && Boolean(resourceId),
    staleTime: 10_000,
  });
}

export function useAuditAnalyticsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.auditAnalytics,
    queryFn: fetchAuditAnalytics,
    enabled,
    staleTime: 20_000,
  });
}

export function useIntegrityBatchesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.integrityBatches,
    queryFn: fetchIntegrityBatches,
    enabled,
    staleTime: 15_000,
  });
}

export function useSecurityEventsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.securityEvents,
    queryFn: fetchSecurityEvents,
    enabled,
    staleTime: 15_000,
  });
}

export function usePolicyConfigQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.policyConfig,
    queryFn: fetchPolicyConfig,
    enabled,
    staleTime: 30_000,
  });
}

export function useVerificationHistoryQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.verificationHistory,
    queryFn: fetchVerificationHistory,
    enabled,
    staleTime: 15_000,
  });
}
