import { Router, Request, Response } from "express";
import { z } from "zod";
import { createRegistrationIntent } from "../services/userService.js";
import { UserProfile } from "../models/UserProfile.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";
import { runBackfill } from "../services/blockchainListener.js";

const router = Router();

const registerIntentSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  department: z.string().optional(),
});

/**
 * POST /api/users/register-intent
 * Creates the off-chain profile and returns the offChainRefHash the
 * frontend must submit via IdentityContract.registerIdentity() directly
 * from the user's own wallet.
 */
router.post("/register-intent", async (req: Request, res: Response) => {
  const parsed = registerIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const result = await createRegistrationIntent(parsed.data);
  res.status(201).json(result);
});

/**
 * GET /api/users/me
 * Returns the profile linked to the authenticated wallet, if any.
 */
router.get("/me", requireAuth, async (req: Request, res: Response) => {
  const profile = await UserProfile.findOne({ walletAddress: req.user?.address }).sort({ createdAt: -1 });

  if (!profile) {
    return res.status(404).json({ error: "No profile linked to this wallet yet" });
  }

  res.json(profile);
});

/**
 * GET /api/users/pending
 * Admin-only: lists profiles awaiting approval (status PendingApproval).
 * The admin still approves via their own wallet calling approveIdentity()
 * directly - this route only surfaces who's waiting.
 */
router.get("/pending", requireAuth, requireActiveIdentity, requireRole("ADMIN_ROLE"), async (_req: Request, res: Response) => {
  const pending = await UserProfile.find({ status: "PendingApproval" });
  res.json(pending);
});

/**
 * GET /api/users/all
 * Admin-only: lists all registered user profiles across statuses.
 */
router.get("/all", requireAuth, requireActiveIdentity, requireRole("ADMIN_ROLE"), async (_req: Request, res: Response) => {
  const users = await UserProfile.find().sort({ createdAt: -1 });
  res.json(users);
});

/**
 * POST /api/users/sync
 * Runs an immediate chain backfill so newly registered/approved/revoked
 * identities and credentials reflect in MongoDB right after tx.wait().
 */
router.post("/sync", requireAuth, async (_req: Request, res: Response) => {
  await runBackfill();
  res.json({ synced: true });
});

export default router;
