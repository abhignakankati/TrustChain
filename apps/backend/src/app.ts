import express, { Express, Router } from "express";
import helmet from "helmet";
import cors from "cors";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import passport from "./config/passport.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import credentialRoutes from "./routes/credentialRoutes.js";
import accessRoutes from "./routes/accessRoutes.js";
import delegationRoutes from "./routes/delegationRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import { requireAuth, requireActiveIdentity } from "./middleware/auth.js";
import { generalLimiter } from "./middleware/rateLimiters.js";
import { getChainHealth } from "./services/blockchainListener.js";
import { UserProfile } from "./models/UserProfile.js";
import { CredentialRecord } from "./models/CredentialRecord.js";
import { ResourceRecord } from "./models/ResourceRecord.js";
import { AuditLog } from "./models/AuditLog.js";

const READY_STATE_LABELS: Record<number, string> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

export const mountedRouters: ReadonlyArray<readonly [string, Router]> = [
  ["/api/auth", authRoutes],
  ["/api/users", userRoutes],
  ["/api/credentials", credentialRoutes],
  ["/api/access", accessRoutes],
  ["/api/delegation", delegationRoutes],
  ["/api/audit", auditRoutes],
];

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.allowedOrigins,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(passport.initialize());
  app.use("/api", generalLimiter);

  app.get("/health", async (_req, res) => {
    const started = performance.now();
    const dbState = mongoose.connection.readyState;
    const dbConnected = dbState === 1;
    const chain = await getChainHealth();

    let indexerLagBlocks = 0;
    if (dbConnected && chain.status === "connected" && typeof chain.blockNumber === "number") {
      const latestLog = await AuditLog.findOne().sort({ blockNumber: -1 }).select("blockNumber").lean();
      if (latestLog && typeof latestLog.blockNumber === "number") {
        indexerLagBlocks = Math.max(0, chain.blockNumber - latestLog.blockNumber);
      }
    }

    const overallStatus = !dbConnected ? "error" : chain.status === "connected" ? "ok" : "degraded";
    const statusCode = dbConnected ? 200 : 503;

    res.status(statusCode).json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      database: {
        status: READY_STATE_LABELS[dbState] ?? "unknown",
      },
      chain,
      indexerLagBlocks,
      apiLatencyMs: Math.max(1, Math.round(performance.now() - started)),
    });
  });

  app.get("/api/stats", async (_req, res) => {
    const [activeIdentities, credentialsIssued, resourcesProtected, auditEventsAnchored] = await Promise.all([
      UserProfile.countDocuments({ status: "Active" }),
      CredentialRecord.countDocuments(),
      ResourceRecord.countDocuments(),
      AuditLog.countDocuments(),
    ]);

    res.json({
      activeIdentities,
      credentialsIssued,
      resourcesProtected,
      auditEventsAnchored,
    });
  });

  for (const [prefix, router] of mountedRouters) {
    app.use(prefix, router);
  }

  app.get("/api/me", requireAuth, requireActiveIdentity, (req, res) => {
    res.json({ address: req.user?.address, status: "active" });
  });

  return app;
}
