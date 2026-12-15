import http from "http";
import { createHash } from "crypto";
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { ethers } from "ethers";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "./mongoHelper.js";
import { env } from "../config/env.js";
import { UserProfile } from "../models/UserProfile.js";
import { CredentialRecord } from "../models/CredentialRecord.js";
import { ResourceRecord } from "../models/ResourceRecord.js";
import { AuditLog } from "../models/AuditLog.js";
import { IntegrityBatch } from "../models/IntegrityBatch.js";
import { DelegationGrant } from "../models/DelegationGrant.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { hashToken } from "../services/authService.js";
import { computeEventsMerkleRoot } from "../services/securityService.js";
import { AccessRequestRecord } from "../models/AccessRequestRecord.js";
import { recordEvent } from "../services/blockchainListener.js";
import identityAbi from "../contracts/abis/IdentityContract.json" with { type: "json" };
import credAbi from "../contracts/abis/CredentialContract.json" with { type: "json" };

const ADMIN_ADDR = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266";
const ISSUER_ADDR = "0x70997970c51812dc3a010c7d01b50e0d17dc79c8";
const VERIFIER_ADDR = "0x90f79bf6eb2c4f870365e785982e1f101e93b906";
const USER_ADDR = "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc";

const ADMIN_ROLE_HASH = ethers.keccak256(ethers.toUtf8Bytes("ADMIN_ROLE"));
const ISSUER_ROLE_HASH = ethers.keccak256(ethers.toUtf8Bytes("ISSUER_ROLE"));
const VERIFIER_ROLE_HASH = ethers.keccak256(ethers.toUtf8Bytes("VERIFIER_ROLE"));

function makeJwt(address: string, fid = "fid-test-1") {
  return jwt.sign({ sub: address.toLowerCase(), jti: `jti-${Math.random()}`, fid }, env.JWT_SECRET, {
    expiresIn: "15m",
  });
}

function startMockChainRpc(port = 18545) {
  const idIface = new ethers.Interface(identityAbi.abi);
  const credIface = new ethers.Interface(credAbi.abi);

  const server = http.createServer((req, res) => {
    if (req.method !== "POST") {
      res.writeHead(404);
      res.end();
      return;
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        res.writeHead(400);
        res.end();
        return;
      }
      const calls = Array.isArray(parsed) ? parsed : [parsed];
      const replies = calls.map((rpc) => {
        if (rpc.method === "eth_chainId") {
          return { jsonrpc: "2.0", id: rpc.id, result: "0x7a69" };
        }
        if (rpc.method === "eth_blockNumber") {
          return { jsonrpc: "2.0", id: rpc.id, result: "0x64" };
        }
        if (rpc.method === "eth_call") {
          const to = String(rpc.params?.[0]?.to ?? "").toLowerCase();
          const data = String(rpc.params?.[0]?.data ?? "");

          if (to === env.IDENTITY_CONTRACT_ADDRESS.toLowerCase()) {
            const decoded = idIface.parseTransaction({ data });
            if (decoded?.name === "isActive") {
              return {
                jsonrpc: "2.0",
                id: rpc.id,
                result: idIface.encodeFunctionResult("isActive", [true]),
              };
            }
            if (decoded?.name === "ADMIN_ROLE") {
              return { jsonrpc: "2.0", id: rpc.id, result: idIface.encodeFunctionResult("ADMIN_ROLE", [ADMIN_ROLE_HASH]) };
            }
            if (decoded?.name === "ISSUER_ROLE") {
              return { jsonrpc: "2.0", id: rpc.id, result: idIface.encodeFunctionResult("ISSUER_ROLE", [ISSUER_ROLE_HASH]) };
            }
            if (decoded?.name === "VERIFIER_ROLE") {
              return {
                jsonrpc: "2.0",
                id: rpc.id,
                result: idIface.encodeFunctionResult("VERIFIER_ROLE", [VERIFIER_ROLE_HASH]),
              };
            }
            if (decoded?.name === "hasRole") {
              const roleHash = String(decoded.args[0]).toLowerCase();
              const wallet = String(decoded.args[1]).toLowerCase();
              const match =
                (roleHash === ADMIN_ROLE_HASH.toLowerCase() && wallet === ADMIN_ADDR) ||
                (roleHash === ISSUER_ROLE_HASH.toLowerCase() && wallet === ISSUER_ADDR) ||
                (roleHash === VERIFIER_ROLE_HASH.toLowerCase() && wallet === VERIFIER_ADDR);
              return { jsonrpc: "2.0", id: rpc.id, result: idIface.encodeFunctionResult("hasRole", [match]) };
            }
          }

          if (to === env.CREDENTIAL_CONTRACT_ADDRESS.toLowerCase()) {
            const decoded = credIface.parseTransaction({ data });
            if (decoded?.name === "isValid") {
              return { jsonrpc: "2.0", id: rpc.id, result: credIface.encodeFunctionResult("isValid", [true]) };
            }
          }

          return { jsonrpc: "2.0", id: rpc.id, result: "0x" };
        }
        return { jsonrpc: "2.0", id: rpc.id, result: null };
      });

      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(Array.isArray(parsed) ? replies : replies[0]));
    });
  });

  return new Promise<http.Server>((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

describe("Backend gaps, role separation enforcement, and integrity/risk APIs", () => {
  const app = createApp();
  let rpcServer: http.Server;

  beforeAll(async () => {
    await startTestDb();
    rpcServer = await startMockChainRpc(18545);
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => rpcServer.close(() => resolve()));
    await stopTestDb();
  });

  it("enforces live role checks: user receives 403 on all admin, issuer, and verifier routes; admin receives 403 on issuer/verifier routes", async () => {
    const userToken = makeJwt(USER_ADDR);
    const adminToken = makeJwt(ADMIN_ADDR);

    const adminOnlyRequests = [
      request(app).get("/api/users/pending").set("Authorization", `Bearer ${userToken}`),
      request(app).get("/api/users/all").set("Authorization", `Bearer ${userToken}`),
      request(app).get("/api/access/grants").set("Authorization", `Bearer ${userToken}`),
      request(app).get("/api/audit/logs").set("Authorization", `Bearer ${userToken}`),
      request(app).get("/api/audit/analytics").set("Authorization", `Bearer ${userToken}`),
      request(app).get("/api/audit/integrity").set("Authorization", `Bearer ${userToken}`),
      request(app).post("/api/audit/integrity/check").set("Authorization", `Bearer ${userToken}`),
      request(app).post("/api/audit/integrity/anchor").set("Authorization", `Bearer ${userToken}`).send({}),
      request(app).get("/api/audit/security").set("Authorization", `Bearer ${userToken}`),
      request(app).get("/api/audit/policy").set("Authorization", `Bearer ${userToken}`),
      request(app)
        .post("/api/audit/policy")
        .set("Authorization", `Bearer ${userToken}`)
        .send({
          allowMaxScore: 30,
          stepUpMaxScore: 70,
          requireStepUpForSensitive: true,
          requireStepUpForCritical: true,
          requireStepUpForRevocation: true,
          maxSessionHours: 24,
        }),
      request(app).get("/api/delegation/list").set("Authorization", `Bearer ${userToken}`),
      request(app).post("/api/delegation/admin/revoke-by-id").set("Authorization", `Bearer ${userToken}`).send({ id: "1" }),
    ];

    const adminResults = await Promise.all(adminOnlyRequests);
    for (const res of adminResults) {
      expect(res.status).toBe(403);
    }

    // Both user and admin (without ISSUER_ROLE / VERIFIER_ROLE) receive 403 on issuer & verifier routes
    for (const token of [userToken, adminToken]) {
      const issuedRes = await request(app).get("/api/credentials/issued").set("Authorization", `Bearer ${token}`);
      expect(issuedRes.status).toBe(403);

      const uploadRes = await request(app).post("/api/credentials/upload").set("Authorization", `Bearer ${token}`);
      expect(uploadRes.status).toBe(403);

      const claimsRes = await request(app)
        .post("/api/credentials/0x123/claims")
        .set("Authorization", `Bearer ${token}`)
        .send({ claims: [{ key: "k", label: "K", value: "V" }] });
      expect(claimsRes.status).toBe(403);

      const verifierRes = await request(app).get("/api/delegation/history").set("Authorization", `Bearer ${token}`);
      expect(verifierRes.status).toBe(403);
    }
  });

  it("supports public /api/stats, credential claims + selective-disclosure verify, and verifier history", async () => {
    const issuerToken = makeJwt(ISSUER_ADDR);
    const userToken = makeJwt(USER_ADDR);
    const verifierToken = makeJwt(VERIFIER_ADDR);

    await UserProfile.create({
      name: "Alice",
      email: "alice@trustchain.local",
      walletAddress: USER_ADDR,
      offChainRefHash: "0x" + "aa".repeat(32),
      status: "Active",
    });

    const credId = "0x" + "11".repeat(32);
    const docHash = "0x" + "22".repeat(32);
    await CredentialRecord.create({
      credentialId: credId,
      subject: USER_ADDR,
      issuer: ISSUER_ADDR,
      documentHash: docHash,
      credentialType: "B.Tech Degree",
      ipfsHash: "QmTestCid",
      issuedAt: new Date(),
      expiresAt: null,
      status: "Active",
    });

    const statsRes = await request(app).get("/api/stats");
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.activeIdentities).toBe(1);
    expect(statsRes.body.credentialsIssued).toBe(1);

    const claimsRes = await request(app)
      .post(`/api/credentials/${credId}/claims`)
      .set("Authorization", `Bearer ${issuerToken}`)
      .send({
        claims: [
          { key: "fullName", label: "Full Name", value: "Alice" },
          { key: "gpa", label: "CGPA", value: "9.2" },
        ],
      });
    expect(claimsRes.status).toBe(200);
    expect(claimsRes.body.merkleRoot).toMatch(/^0x[a-f0-9]{64}$/);

    const grantRes = await request(app)
      .post("/api/delegation/grant")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ credentialId: credId, durationHours: 24, disclosedClaimKeys: ["fullName"] });
    expect(grantRes.status).toBe(201);

    const verifyRes = await request(app).get(`/api/delegation/verify/${grantRes.body.token}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.valid).toBe(true);
    expect(verifyRes.body.documentHash).toBe(docHash);
    expect(verifyRes.body.disclosedClaims).toEqual([{ key: "fullName", label: "Full Name", value: "Alice" }]);

    const historyRes = await request(app).get("/api/delegation/history").set("Authorization", `Bearer ${verifierToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.length).toBe(1);
    expect(historyRes.body[0].credentialId).toBe(credId);
  });

  it("computes access risk, JIT request intent, sessions, analytics, policy, and hash-chain integrity", async () => {
    const adminToken = makeJwt(ADMIN_ADDR);
    const userToken = makeJwt(USER_ADDR, "fid-user-active");

    await RefreshToken.create({
      tokenHash: hashToken("sample-refresh-secret"),
      familyId: "fid-user-active",
      address: USER_ADDR,
      expiresAt: new Date(Date.now() + 3600_000),
    });

    const sessionsRes = await request(app).get("/api/auth/sessions").set("Authorization", `Bearer ${userToken}`);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body[0].id).toBe("fid-user-active");
    expect(sessionsRes.body[0].current).toBe(true);

    const resId = ethers.encodeBytes32String("Treasury Vault");
    await ResourceRecord.create({
      resourceId: resId,
      owner: ADMIN_ADDR,
      sensitivityLevel: "Critical",
      approver1: ADMIN_ADDR,
      approver2: ISSUER_ADDR,
      registeredAt: new Date(),
    });

    const intentRes = await request(app)
      .post(`/api/access/requests/${resId}/intent`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ durationHours: 12 });
    expect(intentRes.status).toBe(200);
    expect(intentRes.body.risk.score).toBeGreaterThanOrEqual(60);
    expect(intentRes.body.risk.decision).toBe("Step-up");

    // Audit logs + anchor + integrity verification + tamper detection
    const log = await AuditLog.create({
      contractName: "IdentityContract",
      eventName: "IdentityApproved",
      transactionHash: "0x" + "ab".repeat(32),
      logIndex: 0,
      blockNumber: 10,
      actor: ADMIN_ADDR,
      timestamp: new Date(),
    });

    const anchorRes = await request(app)
      .post("/api/audit/integrity/anchor")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({});
    expect(anchorRes.status).toBe(200);
    expect(anchorRes.body.anchoredOnChain).toBe(true);
    expect(anchorRes.body.merkleRoot).toBe(computeEventsMerkleRoot([log]));

    const checkRes = await request(app)
      .post("/api/audit/integrity/check")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(checkRes.status).toBe(200);
    expect(checkRes.body[0].status).toBe("Verified");

    // Simulate tampering in DB and confirm check flags Tampered
    await IntegrityBatch.updateOne({ batchId: anchorRes.body.batchId }, { $set: { merkleRoot: "0x" + "00".repeat(32) } });
    const tamperRes = await request(app)
      .post("/api/audit/integrity/check")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(tamperRes.status).toBe(200);
    expect(tamperRes.body[0].status).toBe("Tampered");

    // Policy update & validation
    const badPolicy = await request(app)
      .post("/api/audit/policy")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        allowMaxScore: 80,
        stepUpMaxScore: 50,
        requireStepUpForSensitive: true,
        requireStepUpForCritical: true,
        requireStepUpForRevocation: true,
        maxSessionHours: 24,
      });
    expect(badPolicy.status).toBe(400);

    const goodPolicy = await request(app)
      .post("/api/audit/policy")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        allowMaxScore: 40,
        stepUpMaxScore: 75,
        requireStepUpForSensitive: true,
        requireStepUpForCritical: true,
        requireStepUpForRevocation: true,
        maxSessionHours: 12,
      });
    expect(goodPolicy.status).toBe(200);
    expect(goodPolicy.body.allowMaxScore).toBe(40);

    const analyticsRes = await request(app).get("/api/audit/analytics").set("Authorization", `Bearer ${adminToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.kpis.totalAuditEvents).toBe(1);

    const secRes = await request(app).get("/api/audit/security").set("Authorization", `Bearer ${adminToken}`);
    expect(secRes.status).toBe(200);
    expect(secRes.body.some((e: { type: string }) => e.type === "policy_updated")).toBe(true);

    // Admin lists delegations
    await DelegationGrant.create({
      credentialId: "0x" + "99".repeat(32),
      grantedBy: USER_ADDR,
      tokenHash: "abc123",
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const delList = await request(app).get("/api/delegation/list").set("Authorization", `Bearer ${adminToken}`);
    expect(delList.status).toBe(200);
    expect(delList.body.length).toBe(1);
  });

  it("supports chain sync endpoints and IdentityStatusChanged indexing", async () => {
    const userToken = makeJwt(USER_ADDR);
    const resId = ethers.encodeBytes32String("Treasury Vault");

    await UserProfile.create({
      name: "Alice",
      email: "alice@trustchain.local",
      walletAddress: USER_ADDR,
      offChainRefHash: "0x" + "cc".repeat(32),
      status: "Active",
    });

    await AccessRequestRecord.create({
      resourceId: resId,
      requester: USER_ADDR,
      status: "Pending",
      currentlyGranted: false,
      requestedAt: new Date(),
    });

    const userSync = await request(app).post("/api/users/sync").set("Authorization", `Bearer ${userToken}`).send({});
    expect(userSync.status).toBe(200);
    expect(userSync.body.synced).toBe(true);

    const accessSync = await request(app)
      .post("/api/access/sync")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ resourceId: resId, requester: USER_ADDR });
    expect(accessSync.status).toBe(200);
    expect(accessSync.body.synced).toBe(true);

    // Simulate IdentityStatusChanged event (Active -> Suspended = 3)
    const idIface = new ethers.Interface(identityAbi.abi);
    const fragment = idIface.getEvent("IdentityStatusChanged")!;
    await recordEvent(
      "IdentityContract",
      {
        name: "IdentityStatusChanged",
        fragment,
        args: idIface.decodeEventLog(
          fragment,
          ethers.AbiCoder.defaultAbiCoder().encode(
            ["uint8", "uint8", "uint256"],
            [2, 3, Math.floor(Date.now() / 1000)]
          ),
          [
            fragment.topicHash,
            ethers.zeroPadValue(USER_ADDR, 32),
            ethers.zeroPadValue(ADMIN_ADDR, 32),
          ]
        ),
      },
      {
        transactionHash: "0x" + "ef".repeat(32),
        blockNumber: 42,
        index: 0,
        getBlock: async () => ({ timestamp: Math.floor(Date.now() / 1000) }),
      }
    );

    const updatedUser = await UserProfile.findOne({ walletAddress: USER_ADDR });
    expect(updatedUser?.status).toBe("Suspended");
  });
});
