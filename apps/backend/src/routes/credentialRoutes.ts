import { createHash } from "crypto";
import { Router, Request, Response } from "express";
import multer from "multer";
import { z } from "zod";
import { uploadToIpfs } from "../services/pinataService.js";
import { CredentialRecord } from "../models/CredentialRecord.js";
import { requireAuth, requireActiveIdentity, requireRole } from "../middleware/auth.js";

const router = Router();

const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/png", "image/jpeg", "image/webp"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(new Error("Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP"));
    }
    callback(null, true);
  },
});

function computeClaimsMerkleRoot(claims: Array<{ key: string; value: string }>): string {
  if (claims.length === 0) return "0x" + createHash("sha256").update("empty").digest("hex");
  let layer = claims.map((c) => "0x" + createHash("sha256").update(`${c.key}:${c.value}`).digest("hex"));
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      next.push("0x" + createHash("sha256").update(`${left}${right}`).digest("hex"));
    }
    layer = next;
  }
  return layer[0];
}

router.post(
  "/upload",
  requireAuth,
  requireActiveIdentity,
  requireRole("ISSUER_ROLE"),
  upload.single("file"),
  async (req: Request, res: Response) => {
    if (!req.file) {
      return res.status(400).json({ error: "No file provided" });
    }

    try {
      const result = await uploadToIpfs(req.file.buffer, req.file.originalname);
      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: "Failed to upload document" });
    }
  }
);

router.get("/mine", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const credentials = await CredentialRecord.find({ subject: req.user?.address }).sort({ issuedAt: -1 });
  res.json(credentials);
});

router.get("/issued", requireAuth, requireActiveIdentity, requireRole("ISSUER_ROLE"), async (req: Request, res: Response) => {
  const credentials = await CredentialRecord.find({ issuer: req.user?.address }).sort({ issuedAt: -1 });
  res.json(credentials);
});

const revokeIntentSchema = z.object({
  credentialId: z.string().min(1),
});

router.post("/revoke-intent", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const parsed = revokeIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const record = await CredentialRecord.findOne({ credentialId: parsed.data.credentialId });
  if (!record) {
    return res.status(404).json({ error: "Credential not found" });
  }

  const callerAddress = req.user?.address;
  const isIssuer = record.issuer === callerAddress;

  if (!isIssuer) {
    return res.status(403).json({
      error: "Only the original issuer (or an admin, verified on-chain) may revoke this credential",
    });
  }

  res.json({ canRevoke: true, credentialId: record.credentialId });
});

const saveClaimsSchema = z.object({
  claims: z
    .array(
      z.object({
        key: z.string().min(1).max(64),
        label: z.string().min(1).max(120),
        value: z.string().min(1).max(500),
      })
    )
    .min(1)
    .max(30),
});

/**
 * POST /api/credentials/:credentialId/claims
 * Issuer-only: attaches structured selective-disclosure claims and computes
 * a deterministic SHA-256 Merkle root for a credential.
 */
router.post(
  "/:credentialId/claims",
  requireAuth,
  requireActiveIdentity,
  requireRole("ISSUER_ROLE"),
  async (req: Request, res: Response) => {
    const parsed = saveClaimsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
    }

    const credentialId = typeof req.params.credentialId === "string" ? req.params.credentialId : req.params.credentialId[0];
    const record = await CredentialRecord.findOne({ credentialId });
    if (!record) {
      return res.status(404).json({ error: "Credential not found" });
    }
    if (record.issuer !== req.user?.address) {
      return res.status(403).json({ error: "Only the issuing wallet may attach claims" });
    }

    const merkleRoot = computeClaimsMerkleRoot(parsed.data.claims);
    record.claims = parsed.data.claims;
    record.merkleRoot = merkleRoot;
    await record.save();

    res.json(record);
  }
);

/**
 * GET /api/credentials/:credentialId
 * Returns a single credential's details + claims for its subject or issuer.
 */
router.get("/:credentialId", requireAuth, requireActiveIdentity, async (req: Request, res: Response) => {
  const credentialId = typeof req.params.credentialId === "string" ? req.params.credentialId : req.params.credentialId[0];
  const record = await CredentialRecord.findOne({ credentialId });
  if (!record) {
    return res.status(404).json({ error: "Credential not found" });
  }

  const caller = req.user?.address;
  if (record.subject !== caller && record.issuer !== caller) {
    return res.status(403).json({ error: "This credential is not accessible from your account" });
  }

  res.json(record);
});

export default router;
