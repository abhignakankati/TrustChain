import type { CredentialClaim, CredentialRecord } from "@/api/schemas";

export type IssuerCredentialState = "Active" | "Expiring" | "Expired" | "Revoked";

const FOURTEEN_DAYS_MS = 14 * 86_400_000;

export function getIssuerCredentialState(cred: CredentialRecord): IssuerCredentialState {
  if (cred.status === "Revoked") return "Revoked";
  if (cred.expiresAt) {
    const remaining = new Date(cred.expiresAt).getTime() - Date.now();
    if (remaining <= 0) return "Expired";
    if (remaining <= FOURTEEN_DAYS_MS) return "Expiring";
  }
  return "Active";
}

export async function computeFileSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  const bytes = new Uint8Array(digest);
  return (
    "0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface CredentialPreset {
  id: string;
  label: string;
  credentialType: string;
  defaultClaims: CredentialClaim[];
}

export const CREDENTIAL_PRESETS: CredentialPreset[] = [
  {
    id: "degree",
    label: "Academic Degree",
    credentialType: "B.Tech Computer Science Degree",
    defaultClaims: [
      { key: "fullName", label: "Full Name", value: "" },
      { key: "degree", label: "Degree", value: "B.Tech in Computer Science" },
      { key: "honors", label: "Standing", value: "First Class with Distinction" },
      { key: "graduationYear", label: "Graduation Year", value: "2026" },
    ],
  },
  {
    id: "clearance",
    label: "Security Clearance",
    credentialType: "Zero Trust Security Clearance",
    defaultClaims: [
      { key: "clearanceLevel", label: "Clearance Tier", value: "Level 2 (Sensitive)" },
      { key: "department", label: "Department", value: "Computer Science" },
      { key: "backgroundCheck", label: "Background Check", value: "Passed" },
    ],
  },
  {
    id: "lab",
    label: "Lab Access Pass",
    credentialType: "Cryptography Lab Access Pass",
    defaultClaims: [
      { key: "labName", label: "Lab", value: "Cryptography Lab B" },
      { key: "supervisor", label: "Supervisor", value: "Dr. Elena Vance" },
    ],
  },
];
