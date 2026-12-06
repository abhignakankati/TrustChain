import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { ethers } from "ethers";
import { SiweMessage } from "siwe";
import jwt from "jsonwebtoken";
import { createApp } from "../app.js";
import { startTestDb, clearTestDb, stopTestDb } from "./mongoHelper.js";
import { UserProfile } from "../models/UserProfile.js";

const TEST_PRIVATE_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d";

async function loginWithTestWallet(app: ReturnType<typeof createApp>) {
  const wallet = new ethers.Wallet(TEST_PRIVATE_KEY);
  const nonceRes = await request(app).get("/api/auth/nonce").query({ address: wallet.address });
  expect(nonceRes.status).toBe(200);

  const siweMessage = new SiweMessage({
    domain: "localhost",
    address: wallet.address,
    statement: "Sign in to TrustChain",
    uri: "http://localhost:5173",
    version: "1",
    chainId: 31337,
    nonce: nonceRes.body.nonce,
  });
  const message = siweMessage.prepareMessage();
  const signature = await wallet.signMessage(message);

  const verifyRes = await request(app).post("/api/auth/verify").send({ message, signature });
  return { wallet, message, signature, verifyRes };
}

describe("Auth tokens, refresh rotation, reuse detection, and jti revocation", () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await stopTestDb();
  });

  it("issues a 15-minute access token and rotating refresh token on SIWE verify", async () => {
    const { wallet, message, signature, verifyRes } = await loginWithTestWallet(app);

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.address).toBe(wallet.address.toLowerCase());
    expect(typeof verifyRes.body.token).toBe("string");
    expect(typeof verifyRes.body.refreshToken).toBe("string");

    const decoded = jwt.decode(verifyRes.body.token) as { exp: number; iat: number; jti: string; fid: string };
    expect(decoded.exp - decoded.iat).toBe(15 * 60);
    expect(decoded.jti).toBeTruthy();
    expect(decoded.fid).toBeTruthy();

    // Replay of the same SIWE message/nonce must fail
    const replayRes = await request(app).post("/api/auth/verify").send({ message, signature });
    expect(replayRes.status).toBe(401);
  });

  it("rotates refresh tokens and revokes the entire family if an old refresh token is reused", async () => {
    const { verifyRes } = await loginWithTestWallet(app);
    const firstRefreshToken = verifyRes.body.refreshToken as string;

    const refreshRes = await request(app).post("/api/auth/refresh").send({ refreshToken: firstRefreshToken });
    expect(refreshRes.status).toBe(200);
    const secondRefreshToken = refreshRes.body.refreshToken as string;
    expect(secondRefreshToken).toBeTruthy();
    expect(secondRefreshToken).not.toBe(firstRefreshToken);

    // Reuse the already-consumed firstRefreshToken -> triggers family revocation
    const reuseRes = await request(app).post("/api/auth/refresh").send({ refreshToken: firstRefreshToken });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error).toMatch(/reuse/i);

    // Even the legitimate secondRefreshToken in that family must now be rejected
    const familyRevokedRes = await request(app).post("/api/auth/refresh").send({ refreshToken: secondRefreshToken });
    expect(familyRevokedRes.status).toBe(401);
  });

  it("denylists the JWT jti and revokes the refresh family on logout", async () => {
    const { wallet, verifyRes } = await loginWithTestWallet(app);
    const accessToken = verifyRes.body.token as string;
    const refreshToken = verifyRes.body.refreshToken as string;

    await UserProfile.create({
      name: "Alice",
      email: "alice@example.com",
      walletAddress: wallet.address.toLowerCase(),
      offChainRefHash: "0x" + "11".repeat(32),
      status: "PendingApproval",
    });

    const beforeLogout = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(beforeLogout.status).toBe(200);

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ refreshToken });
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.loggedOut).toBe(true);

    // Access token jti is now on the denylist
    const afterLogout = await request(app)
      .get("/api/users/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(afterLogout.status).toBe(401);

    // Refresh token family is also revoked
    const refreshAfterLogout = await request(app).post("/api/auth/refresh").send({ refreshToken });
    expect(refreshAfterLogout.status).toBe(401);
  });
});
