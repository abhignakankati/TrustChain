import { z } from "zod";
import { api, parseResponse } from "./client";
import {
  ActiveSessionSchema,
  HealthResponseSchema,
  NonceResponseSchema,
  VerifyAuthResponseSchema,
  type ActiveSession,
  type HealthResponse,
  type NonceResponse,
  type VerifyAuthResponse,
} from "./schemas";

export async function fetchNonce(address: string): Promise<NonceResponse> {
  const { data } = await api.get("/api/auth/nonce", { params: { address } });
  return parseResponse(NonceResponseSchema, data, "GET /api/auth/nonce");
}

export async function verifySiwe(message: string, signature: string): Promise<VerifyAuthResponse> {
  const { data } = await api.post("/api/auth/verify", { message, signature });
  return parseResponse(VerifyAuthResponseSchema, data, "POST /api/auth/verify");
}

export async function logoutSession(refreshToken?: string | null, accessToken?: string | null): Promise<void> {
  await api.post(
    "/api/auth/logout",
    refreshToken ? { refreshToken } : {},
    accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
  );
}

export async function fetchSystemHealth(): Promise<HealthResponse> {
  const { data } = await api.get("/health");
  return parseResponse(HealthResponseSchema, data, "GET /health");
}

export async function fetchActiveSessions(): Promise<ActiveSession[]> {
  const { data } = await api.get("/api/auth/sessions");
  return parseResponse(z.array(ActiveSessionSchema), data, "GET /api/auth/sessions");
}

export async function revokeSessionByFamily(familyId: string): Promise<void> {
  await api.delete(`/api/auth/sessions/${encodeURIComponent(familyId)}`);
}
