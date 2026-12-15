import { http, HttpResponse, delay } from "msw";
import {
  SEED_ACCESS_REQUESTS,
  SEED_AUDIT_LOGS,
  SEED_CREDENTIALS,
  SEED_DELEGATIONS,
  SEED_HEALTH,
  SEED_INTEGRITY_BATCHES,
  SEED_POLICY,
  SEED_RESOURCES,
  SEED_SECURITY_EVENTS,
  SEED_SESSIONS,
  SEED_STATS,
  SEED_USERS,
} from "./seed";
import type {
  CredentialRecord,
  DelegationRecord,
  IntegrityBatch,
  PolicyConfig,
  VerificationEvent,
} from "@/api/schemas";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:4000";

let issuedCredentials: CredentialRecord[] = [...SEED_CREDENTIALS];
let delegations: DelegationRecord[] = [...SEED_DELEGATIONS];
let verificationHistory: VerificationEvent[] = [
  {
    _id: "ver-01",
    credentialId: SEED_CREDENTIALS[0].credentialId,
    credentialType: SEED_CREDENTIALS[0].credentialType,
    valid: true,
    verifierAddress: SEED_USERS[3].walletAddress,
    checkedAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
  },
  {
    _id: "ver-02",
    credentialId: SEED_CREDENTIALS[2].credentialId,
    credentialType: SEED_CREDENTIALS[2].credentialType,
    valid: false,
    error: "Credential has been revoked on-chain",
    verifierAddress: SEED_USERS[3].walletAddress,
    checkedAt: new Date(Date.now() - 5 * 3600_000).toISOString(),
  },
];
let batches: IntegrityBatch[] = [...SEED_INTEGRITY_BATCHES];
let policy: PolicyConfig = { ...SEED_POLICY };

function urlPattern(path: string) {
  return `${API_BASE}${path}`;
}

export const handlers = [
  http.get(urlPattern("/health"), async () => {
    await delay(120);
    return HttpResponse.json({ ...SEED_HEALTH, timestamp: new Date().toISOString() });
  }),

  http.get(urlPattern("/api/stats"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_STATS);
  }),

  http.get(urlPattern("/api/auth/nonce"), async () => {
    await delay(80);
    return HttpResponse.json({ nonce: "mockNonce1234567890" });
  }),

  http.post(urlPattern("/api/auth/verify"), async ({ request }) => {
    await delay(120);
    const body = (await request.json().catch(() => ({}))) as { message?: string };
    const match = body.message?.match(/0x[a-fA-F0-9]{40}/);
    const address = match?.[0] ?? SEED_USERS[0].walletAddress!;
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(
      JSON.stringify({ sub: address.toLowerCase(), jti: "mock-jti", exp: Math.floor(Date.now() / 1000) + 3600 })
    );
    return HttpResponse.json({
      token: `${header}.${payload}.mock-sig`,
      refreshToken: "mock-refresh-token",
      address: address.toLowerCase(),
    });
  }),

  http.post(urlPattern("/api/auth/refresh"), async () => {
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(
      JSON.stringify({
        sub: SEED_USERS[0].walletAddress,
        jti: "mock-jti-refreshed",
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    );
    return HttpResponse.json({
      token: `${header}.${payload}.mock-sig`,
      refreshToken: "mock-refresh-token-2",
      address: SEED_USERS[0].walletAddress,
    });
  }),

  http.post(urlPattern("/api/auth/logout"), async () => {
    return HttpResponse.json({ loggedOut: true });
  }),

  http.get(urlPattern("/api/auth/sessions"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_SESSIONS);
  }),

  http.delete(urlPattern("/api/auth/sessions/:familyId"), async () => {
    await delay(100);
    return HttpResponse.json({ revoked: true });
  }),

  http.post(urlPattern("/api/users/register-intent"), async () => {
    await delay(150);
    return HttpResponse.json(
      {
        profileId: "usr-new-demo",
        offChainRefHash: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
        status: "PendingOnChain",
      },
      { status: 201 }
    );
  }),

  http.get(urlPattern("/api/users/me"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_USERS[2]);
  }),

  http.get(urlPattern("/api/users/pending"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_USERS.filter((u) => u.status === "PendingApproval"));
  }),

  http.get(urlPattern("/api/users/all"), async () => {
    await delay(120);
    return HttpResponse.json(SEED_USERS);
  }),

  http.post(urlPattern("/api/credentials/upload"), async () => {
    await delay(200);
    return HttpResponse.json(
      {
        ipfsHash: "QmMockUploadedDocumentCidTrustChain99",
        documentHash: "0x3f79bb7b435b05321651daefd374cdc681dc06faa65e374e38337b88ca046dea",
      },
      { status: 201 }
    );
  }),

  http.get(urlPattern("/api/credentials/mine"), async () => {
    await delay(120);
    return HttpResponse.json(SEED_CREDENTIALS);
  }),

  http.get(urlPattern("/api/credentials/issued"), async () => {
    await delay(120);
    return HttpResponse.json(issuedCredentials);
  }),

  http.post(urlPattern("/api/credentials/:id/claims"), async ({ params, request }) => {
    await delay(140);
    const id = decodeURIComponent(String(params.id));
    const body = (await request.json().catch(() => ({}))) as {
      claims?: Array<{ key: string; label: string; value: string }>;
    };
    const claims = body.claims ?? [];
    const idx = issuedCredentials.findIndex((c) => c.credentialId === id);
    const base = idx >= 0 ? issuedCredentials[idx] : issuedCredentials[0];
    const updated: CredentialRecord = {
      ...base,
      claims,
      merkleRoot: `0x${Array.from({ length: 64 }, (_, i) => ((claims.length + i * 7) % 16).toString(16)).join("")}`,
    };
    if (idx >= 0) {
      issuedCredentials[idx] = updated;
    }
    return HttpResponse.json(updated);
  }),

  http.post(urlPattern("/api/credentials/revoke-intent"), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { credentialId?: string };
    return HttpResponse.json({ canRevoke: true, credentialId: body.credentialId ?? "" });
  }),

  http.get(urlPattern("/api/credentials/:id"), async ({ params }) => {
    const id = decodeURIComponent(String(params.id));
    const found = issuedCredentials.find((c) => c.credentialId === id) ?? issuedCredentials[0];
    return HttpResponse.json(found);
  }),

  http.get(urlPattern("/api/access/resources"), async () => {
    await delay(120);
    return HttpResponse.json(SEED_RESOURCES);
  }),

  http.get(urlPattern("/api/access/resources/:resourceId"), async ({ params }) => {
    const id = String(params.resourceId);
    const found = SEED_RESOURCES.find((r) => r.resourceId === id) ?? SEED_RESOURCES[0];
    return HttpResponse.json(found);
  }),

  http.get(urlPattern("/api/access/my-requests"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_ACCESS_REQUESTS);
  }),

  http.get(urlPattern("/api/access/pending-for-me"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_ACCESS_REQUESTS.filter((r) => r.status === "Pending"));
  }),

  http.post(urlPattern("/api/access/sync"), async () => {
    return HttpResponse.json({ synced: true });
  }),

  http.post(urlPattern("/api/users/sync"), async () => {
    return HttpResponse.json({ synced: true });
  }),

  http.get(urlPattern("/api/access/grants"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_ACCESS_REQUESTS.filter((r) => r.currentlyGranted));
  }),

  http.get(urlPattern("/api/access/risk/:resourceId"), async ({ params }) => {
    await delay(80);
    const id = String(params.resourceId);
    const res = SEED_RESOURCES.find((r) => r.resourceId === id);
    const score = res?.sensitivityLevel === "Critical" ? 64 : res?.sensitivityLevel === "Sensitive" ? 38 : 14;
    const decision = score <= 35 ? "Allow" : score <= 70 ? "Step-up" : "Deny";
    return HttpResponse.json({
      score,
      decision,
      signals: [
        "Active on-chain identity verified",
        `${res?.sensitivityLevel ?? "Normal"} resource tier`,
      ],
    });
  }),

  http.post(urlPattern("/api/access/requests/:resourceId/intent"), async ({ params, request }) => {
    await delay(100);
    const id = String(params.resourceId);
    const body = (await request.json().catch(() => ({}))) as { durationHours?: number };
    const duration = body.durationHours ?? 24;
    const res = SEED_RESOURCES.find((r) => r.resourceId === id);
    const score = res?.sensitivityLevel === "Critical" ? 64 : res?.sensitivityLevel === "Sensitive" ? 38 : 14;
    return HttpResponse.json({
      record: {
        resourceId: id,
        requester: SEED_USERS[2].walletAddress!,
        status: res?.sensitivityLevel === "Normal" ? "Granted" : "Pending",
        currentlyGranted: res?.sensitivityLevel === "Normal",
        requestedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + duration * 3600_000).toISOString(),
        riskScore: score,
        riskSignals: ["Active on-chain identity verified"],
      },
      risk: {
        score,
        decision: score <= 35 ? "Allow" : "Step-up",
        signals: ["Active on-chain identity verified", `${res?.sensitivityLevel ?? "Normal"} resource tier`],
      },
    });
  }),

  http.post(urlPattern("/api/delegation/grant"), async ({ request }) => {
    await delay(120);
    const body = (await request.json().catch(() => ({}))) as { credentialId?: string; durationHours?: number };
    const token = `demo-token-${Math.random().toString(36).slice(2, 10)}`;
    const expiresAt = new Date(Date.now() + (body.durationHours ?? 48) * 3600_000).toISOString();
    delegations = [
      {
        id: `del-${Date.now()}`,
        credentialId: body.credentialId ?? SEED_CREDENTIALS[0].credentialId,
        credentialType: SEED_CREDENTIALS[0].credentialType,
        grantedBy: SEED_USERS[2].walletAddress!,
        expiresAt,
        revoked: false,
        createdAt: new Date().toISOString(),
        tokenPreview: token,
      },
      ...delegations,
    ];
    return HttpResponse.json({ token, expiresAt }, { status: 201 });
  }),

  http.get(urlPattern("/api/delegation/verify/:token"), async ({ params }) => {
    await delay(140);
    const token = String(params.token);
    if (token === "demo-expired-token") {
      verificationHistory = [
        {
          _id: `ver-${Date.now()}`,
          credentialId: SEED_CREDENTIALS[1].credentialId,
          credentialType: SEED_CREDENTIALS[1].credentialType,
          valid: false,
          error: "This verification link has expired",
          checkedAt: new Date().toISOString(),
        },
        ...verificationHistory,
      ];
      return HttpResponse.json({ valid: false, error: "This verification link has expired" });
    }
    if (token === "demo-revoked-token") {
      verificationHistory = [
        {
          _id: `ver-${Date.now()}`,
          credentialId: SEED_CREDENTIALS[2].credentialId,
          credentialType: SEED_CREDENTIALS[2].credentialType,
          valid: false,
          error: "This verification link has been revoked",
          checkedAt: new Date().toISOString(),
        },
        ...verificationHistory,
      ];
      return HttpResponse.json({ valid: false, error: "This verification link has been revoked" });
    }
    if (token === "invalid" || token === "not-found") {
      return HttpResponse.json({ valid: false, error: "Invalid or unknown verification token" });
    }
    const cred = SEED_CREDENTIALS[0];
    verificationHistory = [
      {
        _id: `ver-${Date.now()}`,
        credentialId: cred.credentialId,
        credentialType: cred.credentialType,
        valid: true,
        checkedAt: new Date().toISOString(),
      },
      ...verificationHistory,
    ];
    return HttpResponse.json({
      valid: true,
      credentialType: cred.credentialType,
      issuer: cred.issuer,
      subject: cred.subject,
      issuedAt: cred.issuedAt,
      expiresAt: cred.expiresAt,
      documentHash: cred.documentHash,
      merkleRoot: cred.merkleRoot,
      disclosedClaims: cred.claims?.slice(0, 3),
    });
  }),

  http.post(urlPattern("/api/delegation/revoke"), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { credentialId?: string };
    delegations = delegations.map((d) => (d.credentialId === body.credentialId ? { ...d, revoked: true } : d));
    return HttpResponse.json({ revoked: true });
  }),

  http.post(urlPattern("/api/delegation/revoke-by-id"), async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { id?: string };
    delegations = delegations.map((d) => (d.id === body.id ? { ...d, revoked: true } : d));
    return HttpResponse.json({ revoked: true });
  }),

  http.get(urlPattern("/api/delegation/mine"), async ({ request }) => {
    await delay(100);
    const url = new URL(request.url);
    const credId = url.searchParams.get("credentialId");
    return HttpResponse.json(credId ? delegations.filter((d) => d.credentialId === credId) : delegations);
  }),

  http.get(urlPattern("/api/delegation/list"), async () => {
    await delay(100);
    return HttpResponse.json(delegations);
  }),

  http.get(urlPattern("/api/delegation/history"), async () => {
    await delay(100);
    return HttpResponse.json(verificationHistory);
  }),

  http.get(urlPattern("/api/audit/logs"), async () => {
    await delay(120);
    return HttpResponse.json({ logs: SEED_AUDIT_LOGS, total: SEED_AUDIT_LOGS.length, limit: 50, skip: 0 });
  }),

  http.get(urlPattern("/api/audit/my-activity"), async () => {
    await delay(120);
    return HttpResponse.json({ logs: SEED_AUDIT_LOGS, total: SEED_AUDIT_LOGS.length, limit: 50, skip: 0 });
  }),

  http.get(urlPattern("/api/audit/integrity"), async () => {
    await delay(120);
    return HttpResponse.json(batches);
  }),

  http.post(urlPattern("/api/audit/integrity/check"), async () => {
    await delay(300);
    batches = batches.map((b) => ({ ...b, status: "Verified" as const }));
    return HttpResponse.json(batches);
  }),

  http.post(urlPattern("/api/audit/integrity/anchor"), async () => {
    await delay(250);
    const updated: IntegrityBatch = {
      ...batches[batches.length - 1],
      anchoredOnChain: true,
      anchorTxHash: "0x66554433221100ffeeddccbbaa99887766554433221100ffeeddccbbaa998877",
      status: "Verified",
    };
    batches = [...batches.slice(0, -1), updated];
    return HttpResponse.json(updated);
  }),

  http.get(urlPattern("/api/audit/security"), async () => {
    await delay(100);
    return HttpResponse.json(SEED_SECURITY_EVENTS);
  }),

  http.get(urlPattern("/api/audit/policy"), async () => {
    await delay(100);
    return HttpResponse.json(policy);
  }),

  http.post(urlPattern("/api/audit/policy"), async ({ request }) => {
    await delay(150);
    const next = (await request.json()) as PolicyConfig;
    policy = next;
    return HttpResponse.json(policy);
  }),

  http.get(urlPattern("/api/audit/analytics"), async () => {
    await delay(100);
    return HttpResponse.json({
      kpis: {
        pendingUsers: SEED_USERS.filter((u) => u.status === "PendingApproval").length,
        activeUsers: SEED_USERS.filter((u) => u.status === "Active").length,
        totalCredentials: issuedCredentials.length,
        activeGrants: SEED_ACCESS_REQUESTS.filter((r) => r.currentlyGranted).length,
        totalAuditEvents: SEED_AUDIT_LOGS.length,
      },
      credentialsOverTime: [
        { date: "2026-12-01", count: 1 },
        { date: "2026-12-02", count: 1 },
        { date: "2026-12-04", count: 1 },
      ],
      accessByTier: [
        { tier: "Normal", count: 1 },
        { tier: "Sensitive", count: 1 },
        { tier: "Critical", count: 1 },
      ],
      stepUpRate: [
        { name: "Standard Allow", value: 2 },
        { name: "Step-up Triggered", value: 1 },
      ],
      activityHeatmap: [
        { day: 1, hour: 10, count: 2 },
        { day: 2, hour: 14, count: 4 },
        { day: 4, hour: 16, count: 3 },
      ],
    });
  }),
];
