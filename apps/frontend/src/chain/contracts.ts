import { BrowserProvider, Contract, ZeroAddress, decodeBytes32String } from "ethers";
import { CONTRACTS } from "@/lib/contracts";
import type { IdentityStatus, Role } from "@/api/schemas";
import { IS_DEMO_MODE } from "@/api/client";

const STATUSES: IdentityStatus[] = ["None", "Pending", "Active", "Suspended", "Revoked"];

export const MOCK_WALLET_PRESETS: Record<
  string,
  { status: IdentityStatus; role: Role; roles: Role[]; label: string }
> = {
  "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266": {
    status: "Active",
    role: "admin",
    roles: ["admin"],
    label: "Deployer Admin",
  },
  "0x70997970c51812dc3a010c7d01b50e0d17dc79c8": {
    status: "Active",
    role: "issuer",
    roles: ["issuer"],
    label: "University Issuer",
  },
  "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc": {
    status: "Active",
    role: "user",
    roles: ["user"],
    label: "Alice (Member)",
  },
  "0x90f79bf6eb2c4f870365e785982e1f101e93b906": {
    status: "Active",
    role: "verifier",
    roles: ["verifier"],
    label: "External Verifier",
  },
  "0x15d34aaf54267db7d7c367839aaf71a00a2c6a65": {
    status: "Pending",
    role: "user",
    roles: ["user"],
    label: "Pending Applicant",
  },
  "0x9965507d1a55bcc2695c58ba16fb37d819b0a4dc": {
    status: "Suspended",
    role: "user",
    roles: ["user"],
    label: "Suspended Member",
  },
  "0x976ea74026e726554db657fa54763abd0c3a0aa9": {
    status: "Revoked",
    role: "user",
    roles: ["user"],
    label: "Revoked Member",
  },
};

export interface OnChainIdentityResult {
  status: IdentityStatus;
  role: Role;
  roles: Role[];
  checkedAt: number;
  latencyMs: number;
  source: "chain" | "mock";
}

async function assertDeployedContract(provider: BrowserProvider, address: string, label: string) {
  if (!address || address === ZeroAddress) {
    throw new Error(`${label} contract address is not configured.`);
  }
  const code = await provider.getCode(address);
  if (!code || code === "0x" || code === "0x0") {
    throw new Error(
      `${label} is not deployed at ${address} on the active network. Re-run deploy and update your .env contract addresses.`
    );
  }
}

export async function getIdentityContract(withSigner = false) {
  if (!window.ethereum) {
    throw new Error("MetaMask provider is not available");
  }
  const provider = new BrowserProvider(window.ethereum);
  if (withSigner) await assertDeployedContract(provider, CONTRACTS.identity.address, "IdentityContract");
  const runner = withSigner ? await provider.getSigner() : provider;
  return new Contract(CONTRACTS.identity.address, CONTRACTS.identity.abi, runner);
}

export async function getCredentialContract(withSigner = false) {
  if (!window.ethereum) {
    throw new Error("MetaMask provider is not available");
  }
  const provider = new BrowserProvider(window.ethereum);
  if (withSigner) await assertDeployedContract(provider, CONTRACTS.credential.address, "CredentialContract");
  const runner = withSigner ? await provider.getSigner() : provider;
  return new Contract(CONTRACTS.credential.address, CONTRACTS.credential.abi, runner);
}

export async function getAccessContract(withSigner = false) {
  if (!window.ethereum) {
    throw new Error("MetaMask provider is not available");
  }
  const provider = new BrowserProvider(window.ethereum);
  if (withSigner) await assertDeployedContract(provider, CONTRACTS.accessControl.address, "AccessControlContract");
  const runner = withSigner ? await provider.getSigner() : provider;
  return new Contract(CONTRACTS.accessControl.address, CONTRACTS.accessControl.abi, runner);
}

export async function readIdentityOnChain(address: string): Promise<OnChainIdentityResult> {
  const started = performance.now();

  if (IS_DEMO_MODE && !window.ethereum) {
    const preset = MOCK_WALLET_PRESETS[address.toLowerCase()] ?? {
      status: "Active" as const,
      role: "admin" as const,
      roles: ["admin" as const],
    };
    return {
      status: preset.status,
      role: preset.role,
      roles: preset.roles,
      checkedAt: Date.now(),
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
      source: "mock",
    };
  }

  const c = await getIdentityContract(false);
  const id = await c.getIdentity(address);
  const status = STATUSES[Number(id.status)] ?? "None";
  const [isAdmin, isIssuer, isVerifier] = await Promise.all([
    c.ADMIN_ROLE().then((r: string) => c.hasRole(r, address)),
    c.ISSUER_ROLE().then((r: string) => c.hasRole(r, address)),
    c.VERIFIER_ROLE().then((r: string) => c.hasRole(r, address)),
  ]);

  const heldRoles: Role[] = [];
  if (isAdmin) heldRoles.push("admin");
  if (isIssuer) heldRoles.push("issuer");
  if (isVerifier) heldRoles.push("verifier");
  if (heldRoles.length === 0) heldRoles.push("user");

  return {
    status,
    role: heldRoles[0],
    roles: heldRoles,
    checkedAt: Date.now(),
    latencyMs: Math.max(1, Math.round(performance.now() - started)),
    source: "chain",
  };
}

/** Resource ids are bytes32; names registered as short strings decode back to readable text. */
export function decodeResourceName(id: string): string {
  try {
    return decodeBytes32String(id);
  } catch {
    return `${id.slice(0, 10)}…`;
  }
}

export function formatChainError(err: unknown): string {
  const e = err as {
    shortMessage?: string;
    message?: string;
    code?: string;
    error?: { message?: string };
    info?: { error?: { message?: string; data?: { message?: string } } };
    response?: { status?: number; data?: { error?: unknown } };
  };

  const httpStatus = e.response?.status;
  const apiErr = e.response?.data?.error;
  if (apiErr && typeof apiErr === "string") {
    return apiErr;
  }
  if (httpStatus === 401) {
    return "Your session has expired. Please sign in with your wallet again.";
  }
  if (httpStatus === 403) {
    return "This is not available for your account.";
  }
  if (httpStatus === 404) {
    return "The requested record was not found.";
  }
  if (httpStatus === 429) {
    return "Too many requests right now. Please wait a moment and try again.";
  }
  if (httpStatus && httpStatus >= 500) {
    return "The service is temporarily unavailable. Please retry in a moment.";
  }
  if (apiErr) {
    return JSON.stringify(apiErr);
  }

  const nestedMsg = e.info?.error?.data?.message ?? e.info?.error?.message ?? e.error?.message;
  const raw =
    nestedMsg && (!e.shortMessage || e.shortMessage === "could not coalesce error")
      ? nestedMsg
      : e.shortMessage ?? nestedMsg ?? e.message ?? "Something went wrong";

  if (/network error|err_network|failed to fetch/i.test(raw)) {
    return "Unable to reach the TrustChain service. Check your connection and retry.";
  }

  if (/nonce too high|nonce has already been used|incorrect nonce/i.test(raw)) {
    return `${raw} — If you restarted the local Hardhat node, open MetaMask → Settings → Advanced → "Clear activity tab data" to reset its cached nonce, then retry.`;
  }

  if (/resource does not exist/i.test(raw)) {
    return `${raw} — This resource is in MongoDB from an earlier Hardhat session and has not been registered on the current blockchain yet. Run seedResources.ts or register it on-chain below.`;
  }

  return raw;
}
