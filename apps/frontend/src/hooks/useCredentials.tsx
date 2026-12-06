import { StatusPill } from "@/components/shared/StatusPill";
import { getCredentialContract } from "@/chain/contracts";

export interface Cred {
  credentialId: string;
  subject: string;
  issuer: string;
  credentialType: string;
  ipfsHash: string;
  issuedAt: string;
  expiresAt: string | null;
  status: "Active" | "Revoked";
}

export { getCredentialContract };

export const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString() : "Never");

export function StatusBadge({ status }: { status: string }) {
  return <StatusPill status={status} />;
}
