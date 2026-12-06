import type { CredentialRecord } from "@/api/schemas";

export type ComputedCredentialState = "Active" | "Expiring" | "Expired" | "Revoked";

const EXPIRING_SOON_MS = 14 * 24 * 60 * 60 * 1000;

export function getCredentialState(cred: CredentialRecord, nowMs = Date.now()): ComputedCredentialState {
  if (cred.status === "Revoked") return "Revoked";
  if (cred.expiresAt) {
    const exp = new Date(cred.expiresAt).getTime();
    if (exp <= nowMs) return "Expired";
    if (exp - nowMs <= EXPIRING_SOON_MS) return "Expiring";
  }
  return "Active";
}
