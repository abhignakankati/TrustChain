import { Router, Request, Response } from "express";
import { z } from "zod";
import {
  createDelegationGrant,
  listDelegationGrants,
  revokeDelegationById,
  revokeDelegationGrant,
  verifyWithDelegationToken,
} from "../services/delegationService.js";
import { VerificationEvent } from "../models/VerificationEvent.js";
import { verifyLimiter } from "../middleware/rateLimiters.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";

const router = Router();

const createGrantSchema = z.object({
  credentialId: z.string().min(1),
  durationHours: z.number().int().min(1).max(24 * 30).default(48),
  disclosedClaimKeys: z.array(z.string().min(1)).max(30).optional(),
});

router.post("/grant", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const parsed = createGrantSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    const result = await createDelegationGrant(
      parsed.data.credentialId,
      req.user!.address,
      parsed.data.durationHours,
      parsed.data.disclosedClaimKeys
    );
    res.status(201).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create delegation grant";
    res.status(400).json({ error: message });
  }
});

router.get("/verify/:token", verifyLimiter, async (req: Request, res: Response) => {
  const token = typeof req.params.token === "string" ? req.params.token : req.params.token[0];
  if (!token) {
    return res.status(400).json({ error: "Token is required" });
  }

  const result = await verifyWithDelegationToken(token);
  res.json(result);
});

const revokeSchema = z.object({
  credentialId: z.string().min(1),
});

router.post("/revoke", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const parsed = revokeSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    await revokeDelegationGrant(parsed.data.credentialId, req.user!.address);
    res.json({ revoked: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to revoke delegation grant";
    res.status(400).json({ error: message });
  }
});

const revokeByIdSchema = z.object({
  id: z.string().min(1),
});

router.post("/revoke-by-id", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const parsed = revokeByIdSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    await revokeDelegationById(parsed.data.id, req.user!.address, false);
    res.json({ revoked: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to revoke delegation grant";
    res.status(403).json({ error: message });
  }
});

router.post(
  "/admin/revoke-by-id",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (req: Request, res: Response) => {
    const parsed = revokeByIdSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    }

    try {
      await revokeDelegationById(parsed.data.id, req.user!.address, true);
      res.json({ revoked: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to revoke delegation grant";
      res.status(404).json({ error: message });
    }
  }
);

router.get("/mine", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const credentialId = typeof req.query.credentialId === "string" ? req.query.credentialId : undefined;
  const list = await listDelegationGrants({
    grantedBy: req.user!.address,
    credentialId,
  });
  res.json(list);
});

router.get(
  "/list",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (_req: Request, res: Response) => {
    const list = await listDelegationGrants();
    res.json(list);
  }
);

router.get(
  "/history",
  requireAuth,
  requireActiveIdentity,
  requireRole("VERIFIER_ROLE"),
  async (_req: Request, res: Response) => {
    const history = await VerificationEvent.find().sort({ checkedAt: -1 }).limit(100).lean();
    res.json(history);
  }
);

export default router;
