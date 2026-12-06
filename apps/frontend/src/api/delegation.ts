import { z } from "zod";
import { api, parseResponse } from "./client";
import {
  DelegationGrantResponseSchema,
  DelegationRecordSchema,
  DelegationVerifyResponseSchema,
  VerificationEventSchema,
  type DelegationGrantResponse,
  type DelegationRecord,
  type DelegationVerifyResponse,
  type VerificationEvent,
} from "./schemas";

export async function grantDelegation(
  credentialId: string,
  durationHours = 48,
  disclosedClaimKeys?: string[]
): Promise<DelegationGrantResponse> {
  const { data } = await api.post("/api/delegation/grant", {
    credentialId,
    durationHours,
    ...(disclosedClaimKeys?.length ? { disclosedClaimKeys } : {}),
  });
  return parseResponse(DelegationGrantResponseSchema, data, "POST /api/delegation/grant");
}

export async function verifyDelegationToken(token: string): Promise<DelegationVerifyResponse> {
  const { data } = await api.get(`/api/delegation/verify/${encodeURIComponent(token)}`);
  return parseResponse(DelegationVerifyResponseSchema, data, "GET /api/delegation/verify/:token");
}

export async function revokeDelegation(credentialId: string): Promise<void> {
  await api.post("/api/delegation/revoke", { credentialId });
}

export async function revokeDelegationById(id: string): Promise<void> {
  await api.post("/api/delegation/revoke-by-id", { id });
}

export async function fetchMyDelegations(credentialId?: string): Promise<DelegationRecord[]> {
  const { data } = await api.get("/api/delegation/mine", {
    params: credentialId ? { credentialId } : undefined,
  });
  return parseResponse(z.array(DelegationRecordSchema), data, "GET /api/delegation/mine");
}

export async function fetchDelegations(): Promise<DelegationRecord[]> {
  const { data } = await api.get("/api/delegation/list");
  return parseResponse(z.array(DelegationRecordSchema), data, "GET /api/delegation/list");
}

export async function fetchVerificationHistory(): Promise<VerificationEvent[]> {
  const { data } = await api.get("/api/delegation/history");
  return parseResponse(z.array(VerificationEventSchema), data, "GET /api/delegation/history");
}
