import { z } from "zod";
import { api, parseResponse } from "./client";
import {
  CredentialRecordSchema,
  RevokeIntentResponseSchema,
  UploadCredentialResponseSchema,
  type CredentialRecord,
  type RevokeIntentResponse,
  type UploadCredentialResponse,
} from "./schemas";

export async function uploadCredentialFile(file: File): Promise<UploadCredentialResponse> {
  const fd = new FormData();
  fd.append("file", file);
  const { data } = await api.post("/api/credentials/upload", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return parseResponse(UploadCredentialResponseSchema, data, "POST /api/credentials/upload");
}

export async function fetchMyCredentials(): Promise<CredentialRecord[]> {
  const { data } = await api.get("/api/credentials/mine");
  return parseResponse(z.array(CredentialRecordSchema), data, "GET /api/credentials/mine");
}

export async function fetchIssuedCredentials(): Promise<CredentialRecord[]> {
  const { data } = await api.get("/api/credentials/issued");
  return parseResponse(z.array(CredentialRecordSchema), data, "GET /api/credentials/issued");
}

export async function checkRevokeIntent(credentialId: string): Promise<RevokeIntentResponse> {
  const { data } = await api.post("/api/credentials/revoke-intent", { credentialId });
  return parseResponse(RevokeIntentResponseSchema, data, "POST /api/credentials/revoke-intent");
}

export async function fetchCredentialById(credentialId: string): Promise<CredentialRecord> {
  const { data } = await api.get(`/api/credentials/${encodeURIComponent(credentialId)}`);
  return parseResponse(CredentialRecordSchema, data, "GET /api/credentials/:id");
}

export async function attachCredentialClaims(
  credentialId: string,
  claims: Array<{ key: string; label: string; value: string }>
): Promise<CredentialRecord> {
  const { data } = await api.post(`/api/credentials/${encodeURIComponent(credentialId)}/claims`, { claims });
  return parseResponse(CredentialRecordSchema, data, "POST /api/credentials/:credentialId/claims");
}
