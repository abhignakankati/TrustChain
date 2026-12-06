import crypto from "crypto";
import { SiweMessage, generateNonce } from "siwe";
import jwt from "jsonwebtoken";
import { Nonce } from "../models/Nonce.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { RevokedToken } from "../models/RevokedToken.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { recordSecurityEvent } from "./securityService.js";

const DEFAULT_REFRESH_TTL_MS = 8 * 60 * 60 * 1000;

export function hashToken(rawToken: string): string {
  return crypto.createHmac("sha256", env.SERVER_SALT).update(rawToken).digest("hex");
}

export function parseDurationMs(spec: string, fallbackMs: number): number {
  const match = spec.trim().match(/^(\d+)\s*([smhd])$/i);
  if (!match) {
    const num = Number(spec);
    return Number.isFinite(num) && num > 0 ? num * 1000 : fallbackMs;
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return amount * (multipliers[unit] ?? 1000);
}

/**
 * Generates and persists a fresh nonce for a given wallet address to begin
 * the SIWE login flow. The client embeds this nonce into the SIWE message
 * it asks the user to sign.
 */
export async function issueNonce(address: string): Promise<string> {
  const nonce = generateNonce();

  await Nonce.create({ nonce, address: address.toLowerCase() });

  return nonce;
}

export interface AuthTokensResult {
  success: boolean;
  address?: string;
  token?: string;
  refreshToken?: string;
  error?: string;
}

async function issueSessionTokens(
  address: string,
  familyId?: string
): Promise<{ address: string; token: string; refreshToken: string }> {
  const normalizedAddress = address.toLowerCase();
  const fid = familyId ?? crypto.randomUUID();
  const jti = crypto.randomUUID();

  const token = jwt.sign({ sub: normalizedAddress, jti, fid }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRY as jwt.SignOptions["expiresIn"],
  });

  const rawRefreshToken = crypto.randomBytes(48).toString("hex");
  const refreshTtlMs = parseDurationMs(env.REFRESH_TOKEN_EXPIRY, DEFAULT_REFRESH_TTL_MS);

  await RefreshToken.create({
    tokenHash: hashToken(rawRefreshToken),
    familyId: fid,
    address: normalizedAddress,
    expiresAt: new Date(Date.now() + refreshTtlMs),
  });

  return { address: normalizedAddress, token, refreshToken: rawRefreshToken };
}

/**
 * Verifies a signed SIWE message against a previously issued nonce, and on
 * success issues a short-lived JWT + rotating refresh token. The nonce
 * document is deleted immediately upon successful verification — this is what
 * makes each nonce genuinely one-time-use, preventing replay.
 */
export async function verifySiweSignature(message: string, signature: string): Promise<AuthTokensResult> {
  try {
    const siweMessage = new SiweMessage(message);

    const storedNonce = await Nonce.findOne({ nonce: siweMessage.nonce });
    if (!storedNonce) {
      return { success: false, error: "Nonce not found, expired, or already used" };
    }

    if (storedNonce.address !== siweMessage.address.toLowerCase()) {
      return { success: false, error: "Nonce does not match the signing address" };
    }

    const verification = await siweMessage.verify({
      signature,
      domain: env.SIWE_DOMAIN,
      nonce: siweMessage.nonce,
    });

    if (!verification.success) {
      await recordSecurityEvent({
        severity: "medium",
        type: "login_failure",
        actor: siweMessage.address,
        summary: "SIWE signature verification failed",
      });
      return { success: false, error: "Signature verification failed" };
    }

    // Delete immediately - a nonce is single-use regardless of verification outcome path
    await Nonce.deleteOne({ nonce: siweMessage.nonce });

    const tokens = await issueSessionTokens(siweMessage.address);

    logger.info("SIWE login successful", { address: tokens.address });

    return { success: true, ...tokens };
  } catch (error) {
    logger.error("SIWE verification error", { error });
    return { success: false, error: "Verification failed due to an internal error" };
  }
}

/**
 * Rotates a refresh token. If an already-used or revoked refresh token is
 * presented, revokes the entire token family immediately to contain theft.
 */
export async function refreshAuthSession(rawRefreshToken: string): Promise<AuthTokensResult> {
  const tokenHash = hashToken(rawRefreshToken);
  const existing = await RefreshToken.findOne({ tokenHash });

  if (!existing) {
    return { success: false, error: "Invalid refresh token" };
  }

  if (existing.revoked || existing.used) {
    await RefreshToken.updateMany({ familyId: existing.familyId }, { $set: { revoked: true } });
    await recordSecurityEvent({
      severity: "high",
      type: "step_up_triggered",
      actor: existing.address,
      summary: "Refresh token reuse detected; entire token family revoked",
    });
    logger.warn("Refresh token reuse detected; revoking token family", {
      address: existing.address,
      familyId: existing.familyId,
    });
    return { success: false, error: "Refresh token reuse detected; session revoked" };
  }

  if (existing.expiresAt.getTime() <= Date.now()) {
    return { success: false, error: "Refresh token expired" };
  }

  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: existing._id, used: false, revoked: false },
    { $set: { used: true } },
    { returnDocument: "after" }
  );

  if (!claimed) {
    await RefreshToken.updateMany({ familyId: existing.familyId }, { $set: { revoked: true } });
    logger.warn("Concurrent refresh token reuse detected; revoking token family", {
      address: existing.address,
      familyId: existing.familyId,
    });
    return { success: false, error: "Refresh token reuse detected; session revoked" };
  }

  const tokens = await issueSessionTokens(existing.address, existing.familyId);
  return { success: true, ...tokens };
}

/**
 * Revokes the current access token (by jti denylist) and/or refresh token
 * family so neither can be used again after sign-out.
 */
export async function revokeSession(options: {
  jti?: string;
  fid?: string;
  address?: string;
  exp?: number;
  refreshToken?: string;
}): Promise<void> {
  const { jti, fid, address, exp, refreshToken } = options;

  if (jti && address) {
    const expiresAt = typeof exp === "number" ? new Date(exp * 1000) : new Date(Date.now() + 15 * 60 * 1000);
    await RevokedToken.findOneAndUpdate(
      { jti },
      { $setOnInsert: { jti, address: address.toLowerCase(), expiresAt } },
      { upsert: true }
    );
  }

  if (fid) {
    await RefreshToken.updateMany({ familyId: fid }, { $set: { revoked: true } });
  }

  if (refreshToken) {
    const doc = await RefreshToken.findOne({ tokenHash: hashToken(refreshToken) });
    if (doc) {
      await RefreshToken.updateMany({ familyId: doc.familyId }, { $set: { revoked: true } });
    }
  }
}

export async function listActiveSessions(address: string, currentFid?: string) {
  const tokens = await RefreshToken.find({
    address: address.toLowerCase(),
    revoked: false,
    used: false,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .lean();

  return tokens.map((t) => ({
    id: t.familyId,
    device: "SIWE Wallet Session",
    ipHint: "Verified JWT family",
    issuedAt: t.createdAt.toISOString(),
    expiresAt: t.expiresAt.toISOString(),
    current: currentFid ? t.familyId === currentFid : false,
  }));
}

export async function revokeSessionByFamily(familyId: string, address: string): Promise<boolean> {
  const result = await RefreshToken.updateMany(
    { familyId, address: address.toLowerCase() },
    { $set: { revoked: true } }
  );
  return result.matchedCount > 0;
}
