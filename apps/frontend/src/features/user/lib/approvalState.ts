import type { AccessRequest, Resource } from "@/api/schemas";

export interface ApproverSignState {
  alreadySigned: boolean;
  notOnChain: boolean;
  sensitiveMismatch: boolean;
  canApprove: boolean;
  canDeny: boolean;
  approveLabel: string;
  notice: string | null;
}

/**
 * Computes whether the connected wallet can still approve or deny an access
 * request on-chain, preventing duplicate 1-of-2 signatures or stale off-chain actions.
 */
export function getApproverSignState(
  req: AccessRequest,
  resource: Resource | undefined,
  walletAddress: string | null | undefined,
  acting = false
): ApproverSignState {
  const me = walletAddress?.toLowerCase();
  const isApprover1 = Boolean(me && resource?.approver1 && resource.approver1.toLowerCase() === me);
  const isApprover2 = Boolean(me && resource?.approver2 && resource.approver2.toLowerCase() === me);

  const alreadySigned =
    (isApprover1 && Boolean(req.approvedByApprover1)) ||
    (isApprover2 && Boolean(req.approvedByApprover2));
  const notOnChain = req.onChainExists === false || resource?.onChainExists === false;
  const sensitiveMismatch = resource?.sensitivityLevel === "Sensitive" && !isApprover1;

  const canApprove = !notOnChain && !alreadySigned && !sensitiveMismatch;
  const canDeny = !notOnChain;

  let approveLabel = "Approve on-chain";
  if (acting) approveLabel = "Signing…";
  else if (notOnChain) approveLabel = "Not on active chain";
  else if (alreadySigned) approveLabel = "Signed (awaiting 2nd)";
  else if (sensitiveMismatch) approveLabel = "Approver 1 only";

  let notice: string | null = null;
  if (notOnChain) {
    notice =
      "This request is not present on the active blockchain (e.g., local node restarted). Ask the requester to submit a new on-chain request.";
  } else if (alreadySigned) {
    notice = "Your on-chain signature is recorded (1 of 2). Waiting for the second designated approver.";
  } else if (sensitiveMismatch) {
    notice = "On-chain policy assigns Sensitive sign-off to Approver 1.";
  }

  return {
    alreadySigned,
    notOnChain,
    sensitiveMismatch,
    canApprove,
    canDeny,
    approveLabel,
    notice,
  };
}
