import { Router, Request, Response } from "express";
import { ethers } from "ethers";
import { ResourceRecord } from "../models/ResourceRecord.js";
import { AccessRequestRecord } from "../models/AccessRequestRecord.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { getChainHealth, loadAbi, provider } from "../services/blockchainListener.js";

const router = Router();

/**
 * GET /api/access/resources
 * Lists all registered resources, annotated with live `onChainExists` status
 * so the UI can flag stale off-chain rows left over from a local chain reset.
 */
router.get("/resources", requireAuth, requireActiveIdentity, async (_req: Request, res: Response) => {
  const resources = await ResourceRecord.find().lean();
  const chainHealth = await getChainHealth();

  if (chainHealth.status !== "connected") {
    return res.json(resources.map((r) => ({ ...r, onChainExists: undefined })));
  }

  const accessContract = new ethers.Contract(
    env.ACCESS_CONTROL_CONTRACT_ADDRESS,
    loadAbi("AccessControlContract.json"),
    provider
  );

  const annotated = await Promise.all(
    resources.map(async (r) => {
      try {
        await accessContract.getResource(r.resourceId);
        return { ...r, onChainExists: true };
      } catch {
        return { ...r, onChainExists: false };
      }
    })
  );

  res.json(annotated);
});

/**
 * GET /api/access/resources/:resourceId
 * Returns a single resource's indexed metadata.
 */
router.get("/resources/:resourceId", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const resource = await ResourceRecord.findOne({ resourceId: req.params.resourceId });
  if (!resource) {
    return res.status(404).json({ error: "Resource not found" });
  }
  res.json(resource);
});

/**
 * GET /api/access/my-requests
 * Returns access requests made by the authenticated wallet.
 */
router.get("/my-requests", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const requests = await AccessRequestRecord.find({ requester: req.user?.address });
  res.json(requests);
});

/**
 * GET /api/access/pending-for-me
 * Returns Pending access requests for resources where the authenticated
 * wallet is a designated approver (approver1 or approver2).
 */
router.get("/pending-for-me", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const address = req.user?.address;

  const resourcesIApprove = await ResourceRecord.find({
    $or: [{ approver1: address }, { approver2: address }],
  });
  const resourceIds = resourcesIApprove.map((r) => r.resourceId);

  const pendingRequests = await AccessRequestRecord.find({
    resourceId: { $in: resourceIds },
    status: "Pending",
  });

  res.json(pendingRequests);
});

/**
 * GET /api/access/grants
 * Admin-only: lists currently granted access records so admins/owners
 * can audit active access and trigger on-chain revokeAccess().
 */
router.get("/grants", requireAuth, requireActiveIdentity, requireRole("ADMIN_ROLE"), async (_req: Request, res: Response) => {
  const grants = await AccessRequestRecord.find({ currentlyGranted: true }).sort({ decidedAt: -1 });
  res.json(grants);
});

export default router;
