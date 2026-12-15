import { z } from "zod";
import { api, parseResponse } from "./client";
import {
  AccessRequestSchema,
  ResourceSchema,
  RiskEvaluationSchema,
  type AccessRequest,
  type Resource,
  type RiskEvaluation,
} from "./schemas";

export async function fetchResources(): Promise<Resource[]> {
  const { data } = await api.get("/api/access/resources");
  return parseResponse(z.array(ResourceSchema), data, "GET /api/access/resources");
}

export async function fetchResourceById(resourceId: string): Promise<Resource> {
  const { data } = await api.get(`/api/access/resources/${encodeURIComponent(resourceId)}`);
  return parseResponse(ResourceSchema, data, "GET /api/access/resources/:resourceId");
}

export async function fetchMyAccessRequests(): Promise<AccessRequest[]> {
  const { data } = await api.get("/api/access/my-requests");
  return parseResponse(z.array(AccessRequestSchema), data, "GET /api/access/my-requests");
}

export async function fetchPendingApprovals(): Promise<AccessRequest[]> {
  const { data } = await api.get("/api/access/pending-for-me");
  return parseResponse(z.array(AccessRequestSchema), data, "GET /api/access/pending-for-me");
}

export async function fetchActiveGrants(): Promise<AccessRequest[]> {
  const { data } = await api.get("/api/access/grants");
  return parseResponse(z.array(AccessRequestSchema), data, "GET /api/access/grants");
}

export async function fetchAccessRisk(resourceId: string): Promise<RiskEvaluation> {
  const { data } = await api.get(`/api/access/risk/${encodeURIComponent(resourceId)}`);
  return parseResponse(RiskEvaluationSchema, data, "GET /api/access/risk/:resourceId");
}

export async function submitAccessIntent(
  resourceId: string,
  durationHours: number
): Promise<{ record: AccessRequest; risk: RiskEvaluation }> {
  const { data } = await api.post(`/api/access/requests/${encodeURIComponent(resourceId)}/intent`, {
    durationHours,
  });
  return {
    record: parseResponse(AccessRequestSchema, data.record, "POST /api/access/requests/:resourceId/intent"),
    risk: parseResponse(RiskEvaluationSchema, data.risk, "POST /api/access/requests/:resourceId/intent"),
  };
}

export async function syncAccessState(payload?: {
  resourceId?: string;
  requester?: string;
}): Promise<void> {
  await api.post("/api/access/sync", payload ?? {});
}
