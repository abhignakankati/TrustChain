import { Router, Request, Response } from "express";
import { ethers } from "ethers";
import { z } from "zod";
import { ResourceRecord } from "../models/ResourceRecord.js";
import { AccessRequestRecord } from "../models/AccessRequestRecord.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { getChainHealth, loadAbi, provider } from "../services/blockchainListener.js";
import { evaluateAccessRisk } from "../services/securityService.js";

const router = Router();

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

router.get("/resources/:resourceId", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const resource = await ResourceRecord.findOne({ resourceId: req.params.resourceId });
  if (!resource) {
    return res.status(404).json({ error: "Resource not found" });
  }
  res.json(resource);
});

router.get("/risk/:resourceId", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const resourceId = typeof req.params.resourceId === "string" ? req.params.resourceId : req.params.resourceId[0];
  const resource = await ResourceRecord.findOne({ resourceId }).lean();
  if (!resource) {
    return res.status(404).json({ error: "Resource not found" });
  }
  const evaluation = await evaluateAccessRisk(resource, req.user!.address);
  res.json(evaluation);
});

const requestIntentSchema = z.object({
  durationHours: z.number().int().min(1).max(720).default(24),
});

/**
 * POST /api/access/requests/:resourceId/intent
 * Records JIT duration metadata and Zero Trust risk score before or right
 * after the requester signs requestAccess() on-chain.
 */
router.post(
  "/requests/:resourceId/intent",
  requireAuth,
  requireActiveIdentity,
  async (req: Request, res: Response) => {
    const parsed = requestIntentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    }

    const resourceId = typeof req.params.resourceId === "string" ? req.params.resourceId : req.params.resourceId[0];
    const resource = await ResourceRecord.findOne({ resourceId }).lean();
    if (!resource) {
      return res.status(404).json({ error: "Resource not found" });
    }

    const risk = await evaluateAccessRisk(resource, req.user!.address);
    const expiresAt = new Date(Date.now() + parsed.data.durationHours * 3600_000);

    const record = await AccessRequestRecord.findOneAndUpdate(
      { resourceId, requester: req.user!.address.toLowerCase() },
      {
        $set: {
          durationHours: parsed.data.durationHours,
          expiresAt,
          riskScore: risk.score,
          riskSignals: risk.signals,
        },
        $setOnInsert: {
          status: "Pending",
          currentlyGranted: false,
          requestedAt: new Date(),
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    res.json({ record, risk });
  }
);

router.get("/my-requests", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const requests = await AccessRequestRecord.find({ requester: req.user?.address }).lean();
  res.json(requests);
});

router.get("/pending-for-me", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const address = req.user?.address;

  const resourcesIApprove = await ResourceRecord.find({
    $or: [{ approver1: address }, { approver2: address }],
  }).lean();
  const resourceMap = new Map(resourcesIApprove.map((r) => [r.resourceId, r]));
  const resourceIds = resourcesIApprove.map((r) => r.resourceId);

  const pendingRequests = await AccessRequestRecord.find({
    resourceId: { $in: resourceIds },
    status: "Pending",
  }).lean();

  const enriched = await Promise.all(
    pendingRequests.map(async (reqDoc) => {
      if (typeof reqDoc.riskScore === "number" && reqDoc.riskSignals?.length) {
        return reqDoc;
      }
      const resDoc = resourceMap.get(reqDoc.resourceId);
      if (!resDoc) return reqDoc;
      const risk = await evaluateAccessRisk(resDoc, reqDoc.requester);
      return {
        ...reqDoc,
        riskScore: risk.score,
        riskSignals: risk.signals,
      };
    })
  );

  res.json(enriched);
});

router.get("/grants", requireAuth, requireActiveIdentity, requireRole("ADMIN_ROLE"), async (_req: Request, res: Response) => {
  const grants = await AccessRequestRecord.find({ currentlyGranted: true }).sort({ decidedAt: -1 });
  res.json(grants);
});

export default router;
