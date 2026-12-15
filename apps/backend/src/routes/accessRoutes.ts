import { Router, Request, Response } from "express";
import { ethers } from "ethers";
import { z } from "zod";
import { ResourceRecord } from "../models/ResourceRecord.js";
import { AccessRequestRecord, type AccessRequestStatus } from "../models/AccessRequestRecord.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";
import { env } from "../config/env.js";
import {
  getChainHealth,
  loadAbi,
  provider,
  reconcileAccessRequest,
  runBackfill,
} from "../services/blockchainListener.js";
import { evaluateAccessRisk } from "../services/securityService.js";

interface LeanAccessRequest {
  _id?: unknown;
  resourceId: string;
  requester: string;
  status: AccessRequestStatus;
  currentlyGranted: boolean;
  requestedAt: Date;
  decidedAt: Date | null;
  expiresAt?: Date | null;
  durationHours?: number;
  approvedByApprover1?: boolean;
  approvedByApprover2?: boolean;
  riskScore?: number;
  riskSignals?: string[];
  onChainExists?: boolean;
}

async function syncRequestWithChain(
  reqDoc: LeanAccessRequest,
  accessContract: ethers.Contract | null
): Promise<LeanAccessRequest> {
  if (!accessContract) return reqDoc;
  const live = await reconcileAccessRequest(reqDoc.resourceId, reqDoc.requester, accessContract);
  if (live.onChainExists === undefined) return reqDoc;
  if (!live.onChainExists) return { ...reqDoc, onChainExists: false };
  return {
    ...reqDoc,
    onChainExists: true,
    status: live.status ?? reqDoc.status,
    currentlyGranted: live.currentlyGranted ?? reqDoc.currentlyGranted,
    approvedByApprover1: live.approvedByApprover1 ?? reqDoc.approvedByApprover1,
    approvedByApprover2: live.approvedByApprover2 ?? reqDoc.approvedByApprover2,
  };
}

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
  const requester = req.user?.address?.toLowerCase();
  const requests = await AccessRequestRecord.find({ requester }).lean<LeanAccessRequest[]>();
  const chainHealth = await getChainHealth();

  if (chainHealth.status !== "connected" || !requester) {
    return res.json(requests);
  }

  const accessContract = new ethers.Contract(
    env.ACCESS_CONTROL_CONTRACT_ADDRESS,
    loadAbi("AccessControlContract.json"),
    provider
  );

  const reconciled = await Promise.all(requests.map((doc) => syncRequestWithChain(doc, accessContract)));
  res.json(reconciled);
});

router.get("/pending-for-me", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const address = req.user?.address?.toLowerCase();

  const resourcesIApprove = await ResourceRecord.find({
    $or: [{ approver1: address }, { approver2: address }],
  }).lean();
  const resourceMap = new Map(resourcesIApprove.map((r) => [r.resourceId, r]));
  const resourceIds = resourcesIApprove.map((r) => r.resourceId);

  const pendingRequests = await AccessRequestRecord.find({
    resourceId: { $in: resourceIds },
    status: "Pending",
  }).lean<LeanAccessRequest[]>();

  const chainHealth = await getChainHealth();
  const accessContract =
    chainHealth.status === "connected"
      ? new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, loadAbi("AccessControlContract.json"), provider)
      : null;

  const syncedAll = await Promise.all(pendingRequests.map((doc) => syncRequestWithChain(doc, accessContract)));
  const stillPending = syncedAll.filter((doc) => doc.status === "Pending");

  const enriched = await Promise.all(
    stillPending.map(async (reqDoc) => {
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

const syncBodySchema = z.object({
  resourceId: z.string().min(1).optional(),
  requester: z.string().min(1).optional(),
});

/**
 * POST /api/access/sync
 * Forces an immediate chain event backfill and reconciles a specific access
 * request (including partial 1-of-2 Critical approvals) right after tx.wait().
 */
router.post("/sync", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const parsed = syncBodySchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  await runBackfill();
  let reconciled = null;
  if (parsed.data.resourceId && parsed.data.requester) {
    reconciled = await reconcileAccessRequest(parsed.data.resourceId, parsed.data.requester);
  }
  res.json({ synced: true, reconciled });
});

router.get("/grants", requireAuth, requireActiveIdentity, requireRole("ADMIN_ROLE"), async (_req: Request, res: Response) => {
  const grants = await AccessRequestRecord.find({ currentlyGranted: true }).sort({ decidedAt: -1 });
  res.json(grants);
});

export default router;
