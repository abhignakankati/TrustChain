import { Router, Request, Response } from "express";
import { z } from "zod";
import { ethers } from "ethers";
import jwt from "jsonwebtoken";
import { issueNonce, verifySiweSignature, refreshAuthSession, revokeSession } from "../services/authService.js";
import { nonceLimiter } from "../middleware/rateLimiters.js";
import { logger } from "../config/logger.js";
import { env } from "../config/env.js";
import { RevokedToken } from "../models/RevokedToken.js";

const router = Router();

const nonceRequestSchema = z.object({
  address: z.string().refine((val) => ethers.isAddress(val), "Must be a valid Ethereum address"),
});

/**
 * GET /api/auth/nonce?address=0x...
 * Issues a one-time nonce for the given wallet address to begin SIWE login.
 * The client embeds this nonce into the SIWE message it asks the user to sign.
 */
router.get("/nonce", nonceLimiter, async (req: Request, res: Response) => {
  const parsed = nonceRequestSchema.safeParse({ address: req.query.address });

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    const nonce = await issueNonce(parsed.data.address);
    res.json({ nonce });
  } catch (error) {
    logger.error("Failed to issue nonce", { error });
    res.status(500).json({ error: "Failed to issue nonce" });
  }
});

const verifyRequestSchema = z.object({
  message: z.string().min(1),
  signature: z.string().min(1),
});

/**
 * POST /api/auth/verify
 * Body: { message: string, signature: string }
 * Verifies a signed SIWE message and issues a short-lived JWT + rotating refresh token.
 */
router.post("/verify", async (req: Request, res: Response) => {
  const parsed = verifyRequestSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const result = await verifySiweSignature(parsed.data.message, parsed.data.signature);

  if (!result.success) {
    return res.status(401).json({ error: result.error });
  }

  res.json({ token: result.token, refreshToken: result.refreshToken, address: result.address });
});

const refreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
});

/**
 * POST /api/auth/refresh
 * Body: { refreshToken: string }
 * Exchanges a valid refresh token for a fresh access token and rotated refresh token.
 */
router.post("/refresh", async (req: Request, res: Response) => {
  const parsed = refreshRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const result = await refreshAuthSession(parsed.data.refreshToken);
  if (!result.success) {
    return res.status(401).json({ error: result.error });
  }

  res.json({ token: result.token, refreshToken: result.refreshToken, address: result.address });
});

const logoutRequestSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

/**
 * POST /api/auth/logout
 * Revokes the caller's current access token (jti denylist) and refresh token family.
 */
router.post("/logout", async (req: Request, res: Response) => {
  const parsed = logoutRequestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
  const refreshToken = parsed.data.refreshToken;

  if (!bearerToken && !refreshToken) {
    return res.status(401).json({ error: "Authentication or refresh token required" });
  }

  let decoded: { sub?: string; jti?: string; fid?: string; exp?: number } | undefined;
  if (bearerToken) {
    try {
      const payload = jwt.verify(bearerToken, env.JWT_SECRET);
      if (typeof payload === "object" && payload !== null) {
        decoded = payload as { sub?: string; jti?: string; fid?: string; exp?: number };
        if (decoded.jti && (await RevokedToken.exists({ jti: decoded.jti }))) {
          if (!refreshToken) {
            return res.status(401).json({ error: "Token already revoked" });
          }
          decoded = undefined;
        }
      }
    } catch {
      if (!refreshToken) {
        return res.status(401).json({ error: "Invalid token" });
      }
    }
  }

  await revokeSession({
    jti: decoded?.jti,
    fid: decoded?.fid,
    address: decoded?.sub,
    exp: decoded?.exp,
    refreshToken,
  });

  res.json({ loggedOut: true });
});

export default router;
