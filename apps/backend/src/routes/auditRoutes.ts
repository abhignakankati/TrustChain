import { Router, Request, Response } from "express";
import { z } from "zod";
import { AuditLog } from "../models/AuditLog.js";
import { CredentialRecord } from "../models/CredentialRecord.js";
import { AccessRequestRecord } from "../models/AccessRequestRecord.js";
import { ResourceRecord } from "../models/ResourceRecord.js";
import { IntegrityBatch } from "../models/IntegrityBatch.js";
import { SecurityEvent } from "../models/SecurityEvent.js";
import { UserProfile } from "../models/UserProfile.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";
import {
  anchorLatestAuditBatch,
  getOrCreatePolicy,
  runIntegrityCheck,
  updatePolicyConfig,
} from "../services/securityService.js";

const router = Router();

const logsQuerySchema = z.object({
  contractName: z.string().optional(),
  eventName: z.string().optional(),
  actor: z.string().optional(),
  resourceId: z.string().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  skip: z.coerce.number().int().min(0).default(0),
});

router.get("/logs", requireAuth, requireActiveIdentity, requireRole("ADMIN_ROLE"), async (req: Request, res: Response) => {
  const parsed = logsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const { contractName, eventName, actor, resourceId, fromDate, toDate, limit, skip } = parsed.data;

  const filter: Record<string, unknown> = {};
  if (contractName) filter.contractName = contractName;
  if (eventName) filter.eventName = eventName;
  if (actor) filter.actor = actor.toLowerCase();
  if (resourceId) filter.resourceId = resourceId;
  if (fromDate || toDate) {
    filter.timestamp = {
      ...(fromDate ? { $gte: new Date(fromDate) } : {}),
      ...(toDate ? { $lte: new Date(toDate) } : {}),
    };
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  res.json({ logs, total, limit, skip });
});

router.get("/my-activity", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const parsed = logsQuerySchema.pick({ limit: true, skip: true }).safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const { limit, skip } = parsed.data;
  const filter = { actor: req.user?.address };

  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ timestamp: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  res.json({ logs, total, limit, skip });
});

router.get(
  "/analytics",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (_req: Request, res: Response) => {
    const [pendingUsers, activeUsers, totalCredentials, activeGrants, resources, requests, logs, secEvents] =
      await Promise.all([
        UserProfile.countDocuments({ status: "PendingApproval" }),
        UserProfile.countDocuments({ status: "Active" }),
        CredentialRecord.countDocuments(),
        AccessRequestRecord.countDocuments({ currentlyGranted: true }),
        ResourceRecord.find().lean(),
        AccessRequestRecord.find().lean(),
        AuditLog.find().sort({ timestamp: -1 }).limit(500).lean(),
        SecurityEvent.find().lean(),
      ]);

    const tierByRes = new Map(resources.map((r) => [r.resourceId, r.sensitivityLevel]));
    const tierCounts = { Normal: 0, Sensitive: 0, Critical: 0 };
    for (const reqDoc of requests) {
      const tier = tierByRes.get(reqDoc.resourceId) ?? "Normal";
      tierCounts[tier] += 1;
    }

    const credByDayMap = new Map<string, number>();
    const creds = await CredentialRecord.find().select("issuedAt").lean();
    for (const c of creds) {
      const day = new Date(c.issuedAt).toISOString().slice(0, 10);
      credByDayMap.set(day, (credByDayMap.get(day) ?? 0) + 1);
    }
    const credentialsOverTime = Array.from(credByDayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    const heatmapMap = new Map<string, number>();
    for (const l of logs) {
      const d = new Date(l.timestamp);
      const key = `${d.getUTCDay()}:${d.getUTCHours()}`;
      heatmapMap.set(key, (heatmapMap.get(key) ?? 0) + 1);
    }
    const activityHeatmap = Array.from(heatmapMap.entries()).map(([k, count]) => {
      const [day, hour] = k.split(":").map(Number);
      return { day, hour, count };
    });

    const stepUpEvents = secEvents.filter((e) => e.type === "step_up_triggered").length;
    const totalReq = Math.max(1, requests.length);

    res.json({
      kpis: {
        pendingUsers,
        activeUsers,
        totalCredentials,
        activeGrants,
        totalAuditEvents: logs.length,
      },
      credentialsOverTime,
      accessByTier: [
        { tier: "Normal", count: tierCounts.Normal },
        { tier: "Sensitive", count: tierCounts.Sensitive },
        { tier: "Critical", count: tierCounts.Critical },
      ],
      stepUpRate: [
        { name: "Standard Allow", value: Math.max(0, totalReq - stepUpEvents) },
        { name: "Step-up Triggered", value: stepUpEvents },
      ],
      activityHeatmap,
    });
  }
);

router.get(
  "/integrity",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (_req: Request, res: Response) => {
    const batches = await IntegrityBatch.find().sort({ fromBlock: 1 });
    res.json(batches);
  }
);

router.post(
  "/integrity/check",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (_req: Request, res: Response) => {
    const batches = await runIntegrityCheck();
    res.json(batches);
  }
);

const anchorBodySchema = z.object({
  anchorTxHash: z.string().min(10).optional(),
});

router.post(
  "/integrity/anchor",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (req: Request, res: Response) => {
    const parsed = anchorBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    }
    const batch = await anchorLatestAuditBatch(parsed.data.anchorTxHash);
    res.json(batch);
  }
);

router.get(
  "/security",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (req: Request, res: Response) => {
    const severity = typeof req.query.severity === "string" ? req.query.severity : undefined;
    const type = typeof req.query.type === "string" ? req.query.type : undefined;
    const filter: Record<string, unknown> = {};
    if (severity) filter.severity = severity;
    if (type) filter.type = type;

    const events = await SecurityEvent.find(filter).sort({ timestamp: -1 }).limit(100);
    res.json(events);
  }
);

router.get(
  "/policy",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (_req: Request, res: Response) => {
    const policy = await getOrCreatePolicy();
    res.json(policy);
  }
);

const policySchema = z
  .object({
    allowMaxScore: z.number().int().min(0).max(100),
    stepUpMaxScore: z.number().int().min(0).max(100),
    requireStepUpForSensitive: z.boolean(),
    requireStepUpForCritical: z.boolean(),
    requireStepUpForRevocation: z.boolean(),
    maxSessionHours: z.number().int().min(1).max(720),
  })
  .refine((v) => v.allowMaxScore <= v.stepUpMaxScore, {
    message: "allowMaxScore must be less than or equal to stepUpMaxScore",
  });

router.post(
  "/policy",
  requireAuth,
  requireActiveIdentity,
  requireRole("ADMIN_ROLE"),
  async (req: Request, res: Response) => {
    const parsed = policySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    }
    const updated = await updatePolicyConfig(parsed.data, req.user!.address);
    res.json(updated);
  }
);

export default router;
