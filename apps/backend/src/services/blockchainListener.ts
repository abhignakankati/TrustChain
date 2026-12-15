import { ethers } from "ethers";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { AuditLog } from "../models/AuditLog.js";
import { UserProfile } from "../models/UserProfile.js";
import { CredentialRecord } from "../models/CredentialRecord.js";
import { ResourceRecord, SensitivityLevel } from "../models/ResourceRecord.js";
import { AccessRequestRecord, AccessRequestStatus } from "../models/AccessRequestRecord.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const httpProvider = new ethers.JsonRpcProvider(env.RPC_URL);

const INITIAL_RETRY_DELAY_MS = 5000;
const MAX_RETRY_DELAY_MS = 60000;
const RPC_PROBE_TIMEOUT_MS = 1500;

let activeWsProvider: ethers.WebSocketProvider | null = null;
let retryTimer: NodeJS.Timeout | null = null;
let backfillTimer: NodeJS.Timeout | null = null;
let retryDelayMs = INITIAL_RETRY_DELAY_MS;
let isStopped = true;

export interface ChainHealth {
  status: "connected" | "disconnected";
  blockNumber?: number;
  error?: string;
}

/**
 * Lightweight JSON-RPC probe using fetch so checking chain reachability never
 * triggers Ethers' background network-detection retry loop when RPC is down.
 */
export async function getChainHealth(rpcUrl: string = env.RPC_URL): Promise<ChainHealth> {
  try {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
      signal: AbortSignal.timeout(RPC_PROBE_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { status: "disconnected", error: `HTTP ${response.status}` };
    }

    const body = (await response.json()) as { result?: string; error?: { message?: string } };
    if (!body.result) {
      return { status: "disconnected", error: body.error?.message ?? "Invalid RPC response" };
    }

    return { status: "connected", blockNumber: parseInt(body.result, 16) };
  } catch (error) {
    return {
      status: "disconnected",
      error: error instanceof Error ? error.message : "RPC unreachable",
    };
  }
}

interface TrackedContract {
  name: string;
  address: string;
  abiPath: string;
}

const trackedContracts: TrackedContract[] = [
  { name: "IdentityContract", address: env.IDENTITY_CONTRACT_ADDRESS, abiPath: "IdentityContract.json" },
  { name: "CredentialContract", address: env.CREDENTIAL_CONTRACT_ADDRESS, abiPath: "CredentialContract.json" },
  {
    name: "AccessControlContract",
    address: env.ACCESS_CONTROL_CONTRACT_ADDRESS,
    abiPath: "AccessControlContract.json",
  },
];

function loadAbi(fileName: string): ethers.InterfaceAbi {
  const fullPath = join(__dirname, "..", "contracts", "abis", fileName);
  const artifact = JSON.parse(readFileSync(fullPath, "utf-8"));
  return artifact.abi;
}

function extractFields(fragment: ethers.EventFragment, args: ethers.Result) {
  const details: Record<string, unknown> = {};
  let actor: string | undefined;
  let resourceId: string | undefined;

  for (const input of fragment.inputs) {
    const rawValue = args[input.name as keyof typeof args];
    const value = typeof rawValue === "bigint" ? rawValue.toString() : rawValue;
    details[input.name] = value;

    if (!actor && input.type === "address") {
      actor = value as string;
    }
    if (!resourceId && input.type === "bytes32") {
      resourceId = value as string;
    }
  }

  return { details, actor, resourceId };
}

type EventHandler = (details: Record<string, unknown>) => Promise<void>;

async function handleIdentityRegistered(details: Record<string, unknown>) {
  const wallet = (details.wallet as string)?.toLowerCase();
  const offChainRefHash = details.offChainRefHash as string;
  if (!wallet || !offChainRefHash) return;

  const result = await UserProfile.findOneAndUpdate(
    { offChainRefHash, status: "PendingOnChain" },
    { $set: { walletAddress: wallet, status: "PendingApproval" } }
  );

  if (result) {
    logger.info("Profile linked to wallet after on-chain registration", { wallet, offChainRefHash });
  } else {
    logger.warn("IdentityRegistered event did not match any PendingOnChain profile", { offChainRefHash });
  }
}

async function handleIdentityApproved(details: Record<string, unknown>) {
  const wallet = (details.wallet as string)?.toLowerCase();
  if (!wallet) return;

  const result = await UserProfile.findOneAndUpdate(
    { walletAddress: wallet, status: "PendingApproval" },
    { $set: { status: "Active" } }
  );

  if (result) {
    logger.info("Profile activated after on-chain approval", { wallet });
  }
}

const IDENTITY_STATUSES = ["PendingOnChain", "PendingApproval", "Active", "Suspended", "Revoked"] as const;

async function handleIdentityStatusChanged(details: Record<string, unknown>) {
  const wallet = (details.wallet as string)?.toLowerCase();
  const newStatusRaw = Number(details.newStatus);
  const status = IDENTITY_STATUSES[newStatusRaw];
  if (!wallet || !status) return;

  const result = await UserProfile.findOneAndUpdate({ walletAddress: wallet }, { $set: { status } });
  if (result) {
    logger.info("Profile status updated after IdentityStatusChanged event", { wallet, status });
  }
}

async function handleCredentialIssued(details: Record<string, unknown>) {
  const credentialId = details.credentialId as string;
  const subject = (details.subject as string)?.toLowerCase();
  const issuer = (details.issuer as string)?.toLowerCase();
  const documentHash = details.documentHash as string;
  const expiresAtRaw = details.expiresAt as string;

  if (!credentialId || !subject || !issuer) return;

  const expiresAt = expiresAtRaw && expiresAtRaw !== "0" ? new Date(Number(expiresAtRaw) * 1000) : null;

  let credentialType = "unknown";
  let ipfsHash = "";

  try {
    const abi = loadAbi("CredentialContract.json");
    const contract = new ethers.Contract(env.CREDENTIAL_CONTRACT_ADDRESS, abi, httpProvider);
    const fullRecord = await contract.getCredential(credentialId);
    credentialType = fullRecord.credentialType;
    ipfsHash = fullRecord.ipfsHash;
  } catch (error) {
    logger.error("Failed to fetch full credential record for indexing", { credentialId, error });
  }

  await CredentialRecord.findOneAndUpdate(
    { credentialId },
    {
      $setOnInsert: {
        credentialId,
        subject,
        issuer,
        documentHash,
        credentialType,
        ipfsHash,
        issuedAt: new Date(),
        expiresAt,
        status: "Active",
      },
    },
    { upsert: true }
  );

  logger.info("Credential record indexed after on-chain issuance", { credentialId, subject, issuer, credentialType });
}

async function handleCredentialRevoked(details: Record<string, unknown>) {
  const credentialId = details.credentialId as string;
  if (!credentialId) return;

  const result = await CredentialRecord.findOneAndUpdate(
    { credentialId, status: "Active" },
    { $set: { status: "Revoked" } }
  );

  if (result) {
    logger.info("Credential record marked revoked", { credentialId });
  }
}

const SENSITIVITY_LEVELS: SensitivityLevel[] = ["Normal", "Sensitive", "Critical"];
const REQUEST_STATUSES: AccessRequestStatus[] = ["Pending", "Pending", "Granted", "Denied"];

async function handleResourceRegistered(details: Record<string, unknown>) {
  const resourceId = details.resourceId as string;
  const owner = (details.owner as string)?.toLowerCase();
  const sensitivityLevelRaw = Number(details.sensitivityLevel);

  if (!resourceId || !owner) return;

  let requiredRole = "";
  let requiredAttributeKey = "";
  let requiredAttributeValue = "";
  let approver1 = "";
  let approver2 = "";

  try {
    const abi = loadAbi("AccessControlContract.json");
    const contract = new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, abi, httpProvider);
    const full = await contract.getResource(resourceId);
    requiredRole = full.requiredRole === ethers.ZeroHash ? "" : full.requiredRole;
    requiredAttributeKey = full.requiredAttributeKey === ethers.ZeroHash ? "" : full.requiredAttributeKey;
    requiredAttributeValue = full.requiredAttributeValue === ethers.ZeroHash ? "" : full.requiredAttributeValue;
    approver1 = full.approver1 === ethers.ZeroAddress ? "" : String(full.approver1).toLowerCase();
    approver2 = full.approver2 === ethers.ZeroAddress ? "" : String(full.approver2).toLowerCase();
  } catch (error) {
    logger.warn("Could not read full resource details from chain during indexing", { resourceId, error });
  }

  await ResourceRecord.findOneAndUpdate(
    { resourceId },
    {
      $set: {
        owner,
        sensitivityLevel: SENSITIVITY_LEVELS[sensitivityLevelRaw] ?? "Normal",
        requiredRole,
        requiredAttributeKey,
        requiredAttributeValue,
        approver1,
        approver2,
      },
      $setOnInsert: {
        resourceId,
        registeredAt: new Date(),
      },
    },
    { upsert: true }
  );

  logger.info("Resource indexed after on-chain registration", { resourceId, owner });
}

async function handleApproversUpdated(details: Record<string, unknown>) {
  const resourceId = details.resourceId as string;
  const approver1 = (details.approver1 as string)?.toLowerCase() ?? "";
  const approver2 = (details.approver2 as string)?.toLowerCase() ?? "";
  if (!resourceId) return;

  await ResourceRecord.findOneAndUpdate({ resourceId }, { $set: { approver1, approver2 } });

  logger.info("Resource approvers updated in index", { resourceId });
}

async function handleAccessRequested(details: Record<string, unknown>) {
  const resourceId = details.resourceId as string;
  const requester = (details.requester as string)?.toLowerCase();
  const initialStatusRaw = Number(details.initialStatus);
  if (!resourceId || !requester) return;

  const status = REQUEST_STATUSES[initialStatusRaw] ?? "Pending";

  await AccessRequestRecord.findOneAndUpdate(
    { resourceId, requester },
    {
      $set: {
        status,
        requestedAt: new Date(),
        decidedAt: status === "Pending" ? null : new Date(),
        currentlyGranted: status === "Granted",
        approvedByApprover1: false,
        approvedByApprover2: false,
      },
    },
    { upsert: true }
  );

  logger.info("Access request indexed", { resourceId, requester, status });
}

function getAccessContractReadOnly() {
  return new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, loadAbi("AccessControlContract.json"), httpProvider);
}

export interface ReconciledAccessState {
  onChainExists?: boolean;
  status?: AccessRequestStatus;
  currentlyGranted?: boolean;
  approvedByApprover1?: boolean;
  approvedByApprover2?: boolean;
}

/**
 * Reads live AccessControlContract request & grant state (including partial
 * 1-of-2 approvals that emit no event) and persists updates to MongoDB.
 */
export async function reconcileAccessRequest(
  resourceId: string,
  requester: string,
  accessContract: ethers.Contract = getAccessContractReadOnly()
): Promise<ReconciledAccessState> {
  const normalizedRequester = requester.toLowerCase();
  try {
    const code = await httpProvider.getCode(env.ACCESS_CONTROL_CONTRACT_ADDRESS);
    if (!code || code.length <= 2) {
      return {};
    }
    await accessContract.getResource(resourceId);
    const [chainReq, hasGrant] = await Promise.all([
      accessContract.getAccessRequest(resourceId, normalizedRequester),
      accessContract.hasAccess(normalizedRequester, resourceId),
    ]);

    const statusNum = Number(chainReq.status);
    if (statusNum === 0) {
      return { onChainExists: false };
    }

    const status = REQUEST_STATUSES[statusNum] ?? "Pending";
    const approvedByApprover1 = Boolean(chainReq.approvedByApprover1);
    const approvedByApprover2 = Boolean(chainReq.approvedByApprover2);
    const currentlyGranted = Boolean(hasGrant);
    const decidedAt =
      status === "Pending"
        ? null
        : Number(chainReq.decidedAt) > 0
          ? new Date(Number(chainReq.decidedAt) * 1000)
          : new Date();

    await AccessRequestRecord.findOneAndUpdate(
      { resourceId, requester: normalizedRequester },
      {
        $set: {
          status,
          currentlyGranted,
          approvedByApprover1,
          approvedByApprover2,
          decidedAt,
        },
        $setOnInsert: {
          requestedAt:
            Number(chainReq.requestedAt) > 0 ? new Date(Number(chainReq.requestedAt) * 1000) : new Date(),
        },
      },
      { upsert: true }
    );

    return {
      onChainExists: true,
      status,
      currentlyGranted,
      approvedByApprover1,
      approvedByApprover2,
    };
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "BAD_DATA") {
      return {};
    }
    return { onChainExists: false };
  }
}

async function handleAccessGranted(details: Record<string, unknown>) {
  const resourceId = details.resourceId as string;
  const requester = (details.requester as string)?.toLowerCase();
  if (!resourceId || !requester) return;

  let approvedByApprover1: boolean | undefined;
  let approvedByApprover2: boolean | undefined;
  try {
    const chainReq = await getAccessContractReadOnly().getAccessRequest(resourceId, requester);
    approvedByApprover1 = Boolean(chainReq.approvedByApprover1);
    approvedByApprover2 = Boolean(chainReq.approvedByApprover2);
  } catch {
    // RPC unavailable or contract mock without getAccessRequest; keep existing flags
  }

  await AccessRequestRecord.findOneAndUpdate(
    { resourceId, requester },
    {
      $set: {
        status: "Granted",
        decidedAt: new Date(),
        currentlyGranted: true,
        ...(approvedByApprover1 !== undefined ? { approvedByApprover1 } : {}),
        ...(approvedByApprover2 !== undefined ? { approvedByApprover2 } : {}),
      },
    }
  );

  logger.info("Access request marked Granted", { resourceId, requester });
}

async function handleAccessDenied(details: Record<string, unknown>) {
  const resourceId = details.resourceId as string;
  const requester = (details.requester as string)?.toLowerCase();
  if (!resourceId || !requester) return;

  await AccessRequestRecord.findOneAndUpdate(
    { resourceId, requester },
    { $set: { status: "Denied", decidedAt: new Date(), currentlyGranted: false } }
  );

  logger.info("Access request marked Denied", { resourceId, requester });
}

async function handleAccessRevoked(details: Record<string, unknown>) {
  const resourceId = details.resourceId as string;
  const wallet = (details.wallet as string)?.toLowerCase();
  if (!resourceId || !wallet) return;

  await AccessRequestRecord.findOneAndUpdate(
    { resourceId, requester: wallet },
    { $set: { currentlyGranted: false } }
  );

  logger.info("Access marked revoked in index", { resourceId, wallet });
}

const eventHandlers: Record<string, EventHandler> = {
  "IdentityContract.IdentityRegistered": handleIdentityRegistered,
  "IdentityContract.IdentityApproved": handleIdentityApproved,
  "IdentityContract.IdentityStatusChanged": handleIdentityStatusChanged,
  "CredentialContract.CredentialIssued": handleCredentialIssued,
  "CredentialContract.CredentialRevoked": handleCredentialRevoked,
  "AccessControlContract.ResourceRegistered": handleResourceRegistered,
  "AccessControlContract.ApproversUpdated": handleApproversUpdated,
  "AccessControlContract.AccessRequested": handleAccessRequested,
  "AccessControlContract.AccessGranted": handleAccessGranted,
  "AccessControlContract.AccessDenied": handleAccessDenied,
  "AccessControlContract.AccessRevoked": handleAccessRevoked,
};

async function recordEvent(
  contractName: string,
  parsed: { name: string; args: ethers.Result; fragment: ethers.EventFragment },
  log: { transactionHash: string; blockNumber: number; index: number; getBlock: () => Promise<{ timestamp: number }> }
) {
  try {
    const { details, actor, resourceId } = extractFields(parsed.fragment, parsed.args);
    const block = await log.getBlock();

    await AuditLog.findOneAndUpdate(
      { transactionHash: log.transactionHash, logIndex: log.index },
      {
        $setOnInsert: {
          contractName,
          eventName: parsed.name,
          transactionHash: log.transactionHash,
          logIndex: log.index,
          blockNumber: log.blockNumber,
          actor,
          resourceId,
          details,
          timestamp: new Date(block.timestamp * 1000),
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    const handler = eventHandlers[`${contractName}.${parsed.name}`];
    if (handler) {
      await handler(details);
    }
  } catch (error) {
    logger.error(`Failed to index event: ${contractName}.${parsed.name}`, { error });
  }
}

export async function runBackfill(): Promise<void> {
  const health = await getChainHealth();
  if (health.status !== "connected") {
    logger.warn("Skipping backfill because RPC node is unreachable", { error: health.error });
    return;
  }

  for (const { name, address, abiPath } of trackedContracts) {
    const abi = loadAbi(abiPath);
    const contract = new ethers.Contract(address, abi, httpProvider);

    const eventFragments = contract.interface.fragments.filter(
      (fragment): fragment is ethers.EventFragment => fragment.type === "event"
    );

    for (const fragment of eventFragments) {
      try {
        const logs = await contract.queryFilter(fragment.name, 0, "latest");
        if (!Array.isArray(logs)) continue;

        for (const log of logs) {
          if (!("args" in log)) continue;
          await recordEvent(name, { name: fragment.name, args: log.args, fragment }, log as ethers.EventLog);
        }
      } catch (error) {
        logger.warn(`Backfill query failed for ${name}.${fragment.name}`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
}

function scheduleReconnect(): void {
  if (isStopped || retryTimer) return;

  const delay = retryDelayMs;
  retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);

  logger.warn("Scheduling blockchain WebSocket reconnect", { delayMs: delay });
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void connectWebSocketWithBackoff();
  }, delay);
}

async function handleDisconnect(wsProvider: ethers.WebSocketProvider, reason: string): Promise<void> {
  if (activeWsProvider !== wsProvider) return;
  activeWsProvider = null;

  logger.warn("Blockchain WebSocket disconnected", { reason });
  try {
    await wsProvider.destroy();
  } catch {
    // Ignore teardown errors on already-closed sockets
  }
  scheduleReconnect();
}

async function connectWebSocketWithBackoff(): Promise<void> {
  if (isStopped || activeWsProvider) return;

  const health = await getChainHealth();
  if (health.status !== "connected") {
    logger.warn("RPC node unreachable at listener connect; retrying with backoff", { error: health.error });
    scheduleReconnect();
    return;
  }

  try {
    const wsProvider = new ethers.WebSocketProvider(env.WS_RPC_URL);
    activeWsProvider = wsProvider;

    const rawSocket = wsProvider.websocket as unknown as {
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
    rawSocket?.on?.("error", (err) => {
      void handleDisconnect(wsProvider, err instanceof Error ? err.message : "WebSocket error");
    });
    rawSocket?.on?.("close", () => {
      void handleDisconnect(wsProvider, "WebSocket closed");
    });
    void wsProvider.on("error", (err) => {
      void handleDisconnect(wsProvider, err instanceof Error ? err.message : "Provider error");
    });

    for (const { name, address, abiPath } of trackedContracts) {
      const abi = loadAbi(abiPath);
      const contract = new ethers.Contract(address, abi, wsProvider);

      contract.on("*", async (payload: ethers.ContractEventPayload) => {
        const parsedLog = contract.interface.parseLog(payload.log);
        if (!parsedLog) return;

        await recordEvent(name, parsedLog, payload.log);
      });
    }

    retryDelayMs = INITIAL_RETRY_DELAY_MS;
    logger.info("WebSocket connection established for live event delivery");

    runBackfill().catch((error) => {
      logger.error("Initial backfill after RPC connect failed", { error });
    });
  } catch (error) {
    logger.warn("Failed to initialize WebSocket listener; retrying with backoff", {
      error: error instanceof Error ? error.message : String(error),
    });
    activeWsProvider = null;
    scheduleReconnect();
  }
}

function startPeriodicBackfill(intervalMs: number): void {
  if (backfillTimer) return;
  backfillTimer = setInterval(() => {
    runBackfill().catch((error) => {
      logger.error("Periodic safety-net backfill failed", { error });
    });
  }, intervalMs);
}

export function startListening(): void {
  isStopped = false;
  retryDelayMs = INITIAL_RETRY_DELAY_MS;
  void connectWebSocketWithBackoff();
  startPeriodicBackfill(60 * 1000);
  logger.info("Blockchain listener started (safe backoff + 60s periodic backfill)");
}

export async function stopListening(): Promise<void> {
  isStopped = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (backfillTimer) {
    clearInterval(backfillTimer);
    backfillTimer = null;
  }
  if (activeWsProvider) {
    const current = activeWsProvider;
    activeWsProvider = null;
    try {
      await current.destroy();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export { httpProvider as provider, trackedContracts, loadAbi, recordEvent };
