import { z } from "zod";
import { api, parseResponse } from "./client";
import {
  RegisterIntentResponseSchema,
  SystemStatsSchema,
  UserProfileSchema,
  type RegisterIntentRequest,
  type RegisterIntentResponse,
  type SystemStats,
  type UserProfile,
} from "./schemas";

export async function createRegisterIntent(payload: RegisterIntentRequest): Promise<RegisterIntentResponse> {
  const { data } = await api.post("/api/users/register-intent", payload);
  return parseResponse(RegisterIntentResponseSchema, data, "POST /api/users/register-intent");
}

export async function fetchMyProfile(): Promise<UserProfile> {
  const { data } = await api.get("/api/users/me");
  return parseResponse(UserProfileSchema, data, "GET /api/users/me");
}

export async function fetchPendingUsers(): Promise<UserProfile[]> {
  const { data } = await api.get("/api/users/pending");
  return parseResponse(z.array(UserProfileSchema), data, "GET /api/users/pending");
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const { data } = await api.get("/api/users/all");
  return parseResponse(z.array(UserProfileSchema), data, "GET /api/users/all");
}

export async function fetchSystemStats(): Promise<SystemStats> {
  const { data } = await api.get("/api/stats");
  return parseResponse(SystemStatsSchema, data, "GET /api/stats");
}

export async function syncChainIndex(): Promise<void> {
  await api.post("/api/users/sync");
}
