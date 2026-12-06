import { createHash } from "crypto";
import { AuditLog } from "../models/AuditLog.js";
import { IntegrityBatch, type IIntegrityBatch } from "../models/IntegrityBatch.js";
import { PolicyConfig, type IPolicyConfig } from "../models/PolicyConfig.js";
import { SecurityEvent, type SecurityEventType, type SecuritySeverity } from "../models/SecurityEvent.js";
import type { IResourceRecord } from "../models/ResourceRecord.js";

function sha256Hex(input: string): string {
  return "0x" + createHash("sha256").update(input).digest("hex");
}

export async function recordSecurityEvent(input: {
  severity: SecuritySeverity;
  type: SecurityEventType;
  actor: string;
  summary: string;
  resourceId?: string;
}): Promise<void> {
  try {
    await SecurityEvent.create({
      severity: input.severity,
      type: input.type,
      actor: input.actor.toLowerCase(),
      summary: input.summary,
      resourceId: input.resourceId,
      timestamp: new Date(),
    });
  } catch {
    // Never fail a request purely because telemetry write failed
  }
}

export async function getOrCreatePolicy(): Promise<IPolicyConfig> {
  const existing = await PolicyConfig.findOne({ key: "default" });
  if (existing) return existing;
  return PolicyConfig.create({ key: "default" });
}

export async function updatePolicyConfig(
  input: {
    allowMaxScore: number;
    stepUpMaxScore: number;
    requireStepUpForSensitive: boolean;
    requireStepUpForCritical: boolean;
    requireStepUpForRevocation: boolean;
    maxSessionHours: number;
  },
  adminAddress: string
): Promise<IPolicyConfig> {
  const updated = await PolicyConfig.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        ...input,
        updatedBy: adminAddress.toLowerCase(),
        updatedAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  await recordSecurityEvent({
    severity: "medium",
    type: "policy_updated",
    actor: adminAddress,
    summary: `Zero Trust risk thresholds updated (allow <= ${input.allowMaxScore}, step-up <= ${input.stepUpMaxScore})`,
  });

  return updated!;
}

export async function evaluateAccessRisk(
  resource: Pick<IResourceRecord, "resourceId" | "sensitivityLevel" | "requiredRole" | "requiredAttributeKey">,
  requesterAddress: string
): Promise<{ score: number; decision: "Allow" | "Step-up" | "Deny"; signals: string[] }> {
  const policy = await getOrCreatePolicy();
  const signals: string[] = [];
  let score = 12;

  signals.push("Active on-chain identity verified");

  if (resource.sensitivityLevel === "Sensitive") {
    score += 26;
    signals.push("Sensitive resource tier (+26)");
  } else if (resource.sensitivityLevel === "Critical") {
    score += 48;
    signals.push("Critical resource tier (+48)");
  } else {
    signals.push("Normal resource tier (+0)");
  }

  if (resource.requiredRole || resource.requiredAttributeKey) {
    score += 8;
    signals.push("RBAC/ABAC policy-gated asset (+8)");
  }

  const recentDenials = await SecurityEvent.countDocuments({
    actor: requesterAddress.toLowerCase(),
    type: { $in: ["access_denied", "login_failure"] },
    timestamp: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
  });

  if (recentDenials > 0) {
    const penalty = Math.min(30, recentDenials * 12);
    score += penalty;
    signals.push(`${recentDenials} recent denied/failed event(s) in last 24h (+${penalty})`);
  }

  const clamped = Math.min(100, Math.max(0, score));
  const decision =
    clamped <= policy.allowMaxScore ? "Allow" : clamped <= policy.stepUpMaxScore ? "Step-up" : "Deny";

  return { score: clamped, decision, signals };
}

export function computeEventsMerkleRoot(
  events: Array<{ transactionHash: string; logIndex: number; blockNumber: number; eventName: string }>
): string {
  if (events.length === 0) return sha256Hex("empty-batch");
  let layer = events.map((e) => sha256Hex(`${e.blockNumber}:${e.transactionHash}:${e.logIndex}:${e.eventName}`));
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      next.push(sha256Hex(`${left}${right}`));
    }
    layer = next;
  }
  return layer[0];
}

export async function runIntegrityCheck(): Promise<IIntegrityBatch[]> {
  const batches = await IntegrityBatch.find().sort({ fromBlock: 1 });
  let expectedPrev = "0x" + "0".repeat(64);

  for (const batch of batches) {
    const events = await AuditLog.find({
      blockNumber: { $gte: batch.fromBlock, $lte: batch.toBlock },
    }).sort({ blockNumber: 1, logIndex: 1 });

    const recomputedRoot = computeEventsMerkleRoot(events);
    const expectedBatchHash = sha256Hex(`${batch.prevBatchHash}:${recomputedRoot}:${batch.fromBlock}:${batch.toBlock}`);

    if (batch.prevBatchHash !== expectedPrev) {
      batch.status = "Tampered";
      batch.tamperDetail = `Broken prevBatchHash link at ${batch.batchId} (expected ${expectedPrev.slice(0, 12)}…)`;
    } else if (batch.merkleRoot !== recomputedRoot || batch.batchHash !== expectedBatchHash) {
      batch.status = "Tampered";
      batch.tamperDetail = `Merkle root or batch hash mismatch for blocks ${batch.fromBlock}–${batch.toBlock}`;
    } else {
      batch.status = "Verified";
      batch.tamperDetail = undefined;
    }

    await batch.save();
    expectedPrev = batch.batchHash;
  }

  return IntegrityBatch.find().sort({ fromBlock: 1 });
}

export async function anchorLatestAuditBatch(anchorTxHash?: string): Promise<IIntegrityBatch> {
  const lastBatch = await IntegrityBatch.findOne().sort({ toBlock: -1 });
  const startBlock = lastBatch ? lastBatch.toBlock + 1 : 0;

  const newLogs = await AuditLog.find({ blockNumber: { $gte: startBlock } }).sort({ blockNumber: 1, logIndex: 1 });

  if (newLogs.length === 0 && lastBatch && !lastBatch.anchoredOnChain) {
    lastBatch.anchoredOnChain = true;
    lastBatch.anchorTxHash = anchorTxHash ?? sha256Hex(`anchor:${lastBatch.batchHash}:${Date.now()}`);
    lastBatch.status = "Verified";
    await lastBatch.save();
    return lastBatch;
  }

  const fromBlock = newLogs[0]?.blockNumber ?? startBlock;
  const toBlock = newLogs[newLogs.length - 1]?.blockNumber ?? startBlock;
  const prevBatchHash = lastBatch ? lastBatch.batchHash : "0x" + "0".repeat(64);
  const merkleRoot = computeEventsMerkleRoot(newLogs);
  const batchHash = sha256Hex(`${prevBatchHash}:${merkleRoot}:${fromBlock}:${toBlock}`);
  const batchCount = await IntegrityBatch.countDocuments();

  const created = await IntegrityBatch.create({
    batchId: `batch-${String(batchCount + 1).padStart(3, "0")}`,
    fromBlock,
    toBlock,
    eventCount: newLogs.length,
    merkleRoot,
    prevBatchHash,
    batchHash,
    anchoredOnChain: true,
    anchorTxHash: anchorTxHash ?? sha256Hex(`anchor:${batchHash}:${Date.now()}`),
    timestamp: new Date(),
    status: "Verified",
  });

  return created;
}
