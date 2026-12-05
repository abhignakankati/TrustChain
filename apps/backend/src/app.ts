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
    const dbState = mongoose.connection.readyState;
    const dbConnected = dbState === 1;
    const chain = await getChainHealth();

    const overallStatus = !dbConnected ? "error" : chain.status === "connected" ? "ok" : "degraded";
    const statusCode = dbConnected ? 200 : 503;

    res.status(statusCode).json({
      status: overallStatus,
      timestamp: new Date().toISOString(),
      database: {
        status: READY_STATE_LABELS[dbState] ?? "unknown",
      },
      chain,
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
