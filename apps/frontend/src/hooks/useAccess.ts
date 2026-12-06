import { decodeResourceName, getAccessContract } from "@/chain/contracts";

export interface Resource {
  resourceId: string;
  owner: string;
  sensitivityLevel: "Normal" | "Sensitive" | "Critical";
  requiredRole?: string;
  requiredAttributeKey?: string;
  requiredAttributeValue?: string;
  approver1?: string;
  approver2?: string;
  onChainExists?: boolean;
}

export interface AccessReq {
  resourceId: string;
  requester: string;
  status: "Pending" | "Granted" | "Denied";
  currentlyGranted: boolean;
  requestedAt?: string;
  decidedAt?: string | null;
}

export { getAccessContract };

export function resourceName(id: string): string {
  return decodeResourceName(id);
}
