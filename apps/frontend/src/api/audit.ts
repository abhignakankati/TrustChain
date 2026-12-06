import { z } from "zod";
import { api, parseResponse } from "./client";
import {
  AuditAnalyticsSchema,
  AuditLogsResponseSchema,
  IntegrityBatchSchema,
  PolicyConfigSchema,
  SecurityEventSchema,
  type AuditAnalytics,
  type AuditLogsResponse,
  type IntegrityBatch,
  type PolicyConfig,
  type SecurityEvent,
} from "./schemas";

export interface AuditLogsQuery {
  contractName?: string;
  eventName?: string;
  actor?: string;
  resourceId?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
  skip?: number;
}

export async function fetchAuditLogs(params: AuditLogsQuery = {}): Promise<AuditLogsResponse> {
  const { data } = await api.get("/api/audit/logs", { params });
  return parseResponse(AuditLogsResponseSchema, data, "GET /api/audit/logs");
}

export async function fetchMyActivity(params: { limit?: number; skip?: number } = {}): Promise<AuditLogsResponse> {
  const { data } = await api.get("/api/audit/my-activity", { params });
  return parseResponse(AuditLogsResponseSchema, data, "GET /api/audit/my-activity");
}

export async function fetchIntegrityBatches(): Promise<IntegrityBatch[]> {
  const { data } = await api.get("/api/audit/integrity");
  return parseResponse(z.array(IntegrityBatchSchema), data, "GET /api/audit/integrity");
}

export async function runIntegrityCheck(): Promise<IntegrityBatch[]> {
  const { data } = await api.post("/api/audit/integrity/check");
  return parseResponse(z.array(IntegrityBatchSchema), data, "POST /api/audit/integrity/check");
}

export async function anchorIntegrityBatch(): Promise<IntegrityBatch> {
  const { data } = await api.post("/api/audit/integrity/anchor");
  return parseResponse(IntegrityBatchSchema, data, "POST /api/audit/integrity/anchor");
}

export async function fetchSecurityEvents(): Promise<SecurityEvent[]> {
  const { data } = await api.get("/api/audit/security");
  return parseResponse(z.array(SecurityEventSchema), data, "GET /api/audit/security");
}

export async function fetchPolicyConfig(): Promise<PolicyConfig> {
  const { data } = await api.get("/api/audit/policy");
  return parseResponse(PolicyConfigSchema, data, "GET /api/audit/policy");
}

export async function updatePolicyConfig(config: PolicyConfig): Promise<PolicyConfig> {
  const { data } = await api.post("/api/audit/policy", config);
  return parseResponse(PolicyConfigSchema, data, "POST /api/audit/policy");
}

export async function fetchAuditAnalytics(): Promise<AuditAnalytics> {
  const { data } = await api.get("/api/audit/analytics");
  return parseResponse(AuditAnalyticsSchema, data, "GET /api/audit/analytics");
}
