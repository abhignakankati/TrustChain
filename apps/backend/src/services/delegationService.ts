import { randomBytes, createHash } from "crypto";
import { ethers } from "ethers";
import { DelegationGrant } from "../models/DelegationGrant.js";
import { CredentialRecord } from "../models/CredentialRecord.js";
import { VerificationEvent } from "../models/VerificationEvent.js";
import { provider, loadAbi } from "./blockchainListener.js";
import { env } from "../config/env.js";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

interface CreateGrantResult {
  token: string;
  expiresAt: Date;
  id: string;
}

export async function createDelegationGrant(
  credentialId: string,
  requesterAddress: string,
  durationHours: number,
  disclosedClaimKeys?: string[]
): Promise<CreateGrantResult> {
  const record = await CredentialRecord.findOne({ credentialId });
  if (!record) {
    throw new Error("Credential not found");
  }

  const isAuthorized = record.subject === requesterAddress || record.issuer === requesterAddress;
  if (!isAuthorized) {
    throw new Error("Only the credential's subject or issuer may create a delegation grant");
  }

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);

  const created = await DelegationGrant.create({
    credentialId,
    grantedBy: requesterAddress,
    tokenHash,
    expiresAt,
    disclosedClaimKeys: disclosedClaimKeys?.length ? disclosedClaimKeys : undefined,
  });

  return { token, expiresAt, id: created._id.toString() };
}

interface VerificationResult {
  valid: boolean;
  credentialType?: string;
  issuer?: string;
  subject?: string;
  issuedAt?: Date;
  expiresAt?: Date | null;
  documentHash?: string;
  merkleRoot?: string;
  disclosedClaims?: Array<{ key: string; label: string; value: string }>;
  error?: string;
}

export async function verifyWithDelegationToken(
  token: string,
  verifierAddress?: string
): Promise<VerificationResult> {
  const tokenHash = hashToken(token);

  const grant = await DelegationGrant.findOne({ tokenHash });
  if (!grant) {
    return { valid: false, error: "Invalid or unknown verification token" };
  }
  if (grant.revoked) {
    await VerificationEvent.create({
      credentialId: grant.credentialId,
      valid: false,
      error: "This verification link has been revoked",
      verifierAddress,
    }).catch(() => {});
    return { valid: false, error: "This verification link has been revoked" };
  }
  if (grant.expiresAt < new Date()) {
    await VerificationEvent.create({
      credentialId: grant.credentialId,
      valid: false,
      error: "This verification link has expired",
      verifierAddress,
    }).catch(() => {});
    return { valid: false, error: "This verification link has expired" };
  }

  const record = await CredentialRecord.findOne({ credentialId: grant.credentialId });
  if (!record) {
    return { valid: false, error: "Credential record not found" };
  }

  const abi = loadAbi("CredentialContract.json");
  const contract = new ethers.Contract(env.CREDENTIAL_CONTRACT_ADDRESS, abi, provider);
  const isValidOnChain: boolean = await contract.isValid(grant.credentialId);

  const allClaims = record.claims ?? [];
  const disclosedClaims =
    grant.disclosedClaimKeys && grant.disclosedClaimKeys.length > 0
      ? allClaims
          .filter((c) => grant.disclosedClaimKeys!.includes(c.key))
          .map(({ key, label, value }) => ({ key, label, value }))
      : allClaims.map(({ key, label, value }) => ({ key, label, value }));

  await VerificationEvent.create({
    credentialId: record.credentialId,
    credentialType: record.credentialType,
    valid: isValidOnChain,
    error: isValidOnChain ? undefined : "Credential revoked or expired on-chain",
    verifierAddress,
  }).catch(() => {});

  return {
    valid: isValidOnChain,
    credentialType: record.credentialType,
    issuer: record.issuer,
    subject: record.subject,
    issuedAt: record.issuedAt,
    expiresAt: record.expiresAt,
    documentHash: record.documentHash,
    merkleRoot: record.merkleRoot,
    disclosedClaims,
  };
}

export async function revokeDelegationGrant(credentialId: string, requesterAddress: string): Promise<void> {
  const result = await DelegationGrant.updateMany(
    { credentialId, grantedBy: requesterAddress, revoked: false },
    { $set: { revoked: true } }
  );

  if (result.matchedCount === 0) {
    throw new Error("No active delegation grants found for this credential from this account");
  }
}

export async function revokeDelegationById(id: string, callerAddress: string, isAdmin: boolean): Promise<void> {
  const grant = await DelegationGrant.findById(id);
  if (!grant) {
    throw new Error("Delegation grant not found");
  }
  if (!isAdmin && grant.grantedBy !== callerAddress.toLowerCase()) {
    throw new Error("Only the granter or an admin may revoke this delegation link");
  }
  grant.revoked = true;
  await grant.save();
}

export async function listDelegationGrants(filter: { grantedBy?: string; credentialId?: string } = {}) {
  const query: Record<string, unknown> = {};
  if (filter.grantedBy) query.grantedBy = filter.grantedBy.toLowerCase();
  if (filter.credentialId) query.credentialId = filter.credentialId;

  const grants = await DelegationGrant.find(query).sort({ createdAt: -1 }).lean();
  const credIds = Array.from(new Set(grants.map((g) => g.credentialId)));
  const creds = await CredentialRecord.find({ credentialId: { $in: credIds } })
    .select("credentialId credentialType")
    .lean();
  const typeById = new Map(creds.map((c) => [c.credentialId, c.credentialType]));

  return grants.map((g) => ({
    id: g._id.toString(),
    credentialId: g.credentialId,
    credentialType: typeById.get(g.credentialId) ?? "Credential",
    grantedBy: g.grantedBy,
    expiresAt: g.expiresAt.toISOString(),
    revoked: g.revoked,
    createdAt: g.createdAt.toISOString(),
    disclosedClaimKeys: g.disclosedClaimKeys ?? [],
  }));
}
