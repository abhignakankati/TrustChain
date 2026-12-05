import http from "http";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../app.js";
import { startTestDb, stopTestDb } from "./mongoHelper.js";
import { getChainHealth, startListening, stopListening } from "../services/blockchainListener.js";

describe("Health endpoint and RPC resilience", () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDb();
  });

  afterAll(async () => {
    await stopListening();
    await stopTestDb();
  });

  it("reports degraded chain status on /health when RPC is down without crashing", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("degraded");
    expect(res.body.database.status).toBe("connected");
    expect(res.body.chain.status).toBe("disconnected");
  });

  it("reports connected chain status with blockNumber when RPC responds", async () => {
    const mockRpc = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result: "0x2a" }));
    });

    await new Promise<void>((resolve) => mockRpc.listen(0, "127.0.0.1", resolve));
    const addr = mockRpc.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      const chain = await getChainHealth(`http://127.0.0.1:${port}`);
      expect(chain.status).toBe("connected");
      expect(chain.blockNumber).toBe(42);
    } finally {
      await new Promise<void>((resolve) => mockRpc.close(() => resolve()));
    }
  });

  it("starts and stops the blockchain listener cleanly when the RPC node is down", async () => {
    expect(() => startListening()).not.toThrow();
    await stopListening();
  });
});
