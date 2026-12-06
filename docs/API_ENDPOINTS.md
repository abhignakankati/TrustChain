# TrustChain Backend API Reference (Gap Closure — Milestone F0.5)

All routes enforce `requireAuth` (JWT) and live on-chain `requireActiveIdentity` unless explicitly listed on `ZERO_TRUST_ALLOWLIST` in [allowlist.ts](../../apps/backend/src/routes/allowlist.ts).

## Public & Health Endpoints (Allowlisted)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Returns DB status, Hardhat RPC connectivity, `blockNumber`, `indexerLagBlocks`, and `apiLatencyMs`. |
| `GET` | `/api/stats` | Returns public aggregate counts (`activeIdentities`, `credentialsIssued`, `resourcesProtected`, `auditEventsAnchored`). No PII. |
| `GET` | `/api/delegation/verify/:token` | Verifies a delegation link against `CredentialContract.isValid()`, returning `valid`, `documentHash`, `merkleRoot`, and `disclosedClaims`. |

## Auth & Session Endpoints

| Method | Path | Auth / Role | Purpose |
|---|---|---|---|
| `GET` | `/api/auth/sessions` | Active identity | Lists active non-revoked refresh token session families for the signed-in wallet (no token hashes exposed). |
| `DELETE` | `/api/auth/sessions/:familyId` | Active identity | Revokes a specific session family owned by the caller. |

## Users & Identities

| Method | Path | Auth / Role | Purpose |
|---|---|---|---|
| `GET` | `/api/users/all` | `ADMIN_ROLE` | Lists all indexed user profiles across statuses. |

## Credentials & Claims

| Method | Path | Auth / Role | Purpose |
|---|---|---|---|
| `GET` | `/api/credentials/:credentialId` | Subject or Issuer | Returns credential details, attached claims, and SHA-256 `merkleRoot`. |
| `POST` | `/api/credentials/:credentialId/claims` | `ISSUER_ROLE` (original issuer) | Attaches structured selective-disclosure claims and computes `merkleRoot`. |

## Access Risk & JIT Intent

| Method | Path | Auth / Role | Purpose |
|---|---|---|---|
| `GET` | `/api/access/risk/:resourceId` | Active identity | Computes Zero Trust risk score (`0–100`), decision (`Allow`/`Step-up`/`Deny`), and contributing signals. |
| `POST` | `/api/access/requests/:resourceId/intent` | Active identity | Records requested `durationHours` (`1–720`) and risk evaluation prior to on-chain `requestAccess()`. |
| `GET` | `/api/access/pending-for-me` | Designated approver | Returns pending requests annotated with computed `riskScore` and `riskSignals`. |

## Delegations & Verifier History

| Method | Path | Auth / Role | Purpose |
|---|---|---|---|
| `POST` | `/api/delegation/grant` | Subject or Issuer | Creates a time-bound delegation grant, optionally restricting `disclosedClaimKeys`. |
| `GET` | `/api/delegation/mine` | Active identity | Lists delegation grants created by the caller. |
| `POST` | `/api/delegation/revoke-by-id` | Granter | Revokes a specific delegation grant by `id`. |
| `GET` | `/api/delegation/list` | `ADMIN_ROLE` | Lists all delegation grants across the system. |
| `POST` | `/api/delegation/admin/revoke-by-id` | `ADMIN_ROLE` | Revokes any delegation grant by `id`. |
| `GET` | `/api/delegation/history` | `VERIFIER_ROLE` | Returns recent verification check history (`VerificationEvent`). |

## Admin Analytics, Hash-Chain Integrity, Policy & Security

| Method | Path | Auth / Role | Purpose |
|---|---|---|---|
| `GET` | `/api/audit/analytics` | `ADMIN_ROLE` | Returns KPIs, credential issuance series, access-tier counts, step-up rate, and weekday/hour heatmap. |
| `GET` | `/api/audit/integrity` | `ADMIN_ROLE` | Lists hash-chain `IntegrityBatch` records. |
| `POST` | `/api/audit/integrity/check` | `ADMIN_ROLE` | Recomputes Merkle roots and `prevBatchHash` links, flagging `Verified` or `Tampered`. |
| `POST` | `/api/audit/integrity/anchor` | `ADMIN_ROLE` | Packages unanchored audit logs into a new `IntegrityBatch` and records anchor metadata. |
| `GET` | `/api/audit/policy` | `ADMIN_ROLE` | Reads Zero Trust risk thresholds and step-up rules. |
| `POST` | `/api/audit/policy` | `ADMIN_ROLE` | Updates policy thresholds (Zod-validated) and logs a `SecurityEvent`. |
| `GET` | `/api/audit/security` | `ADMIN_ROLE` | Returns live security events (`access_denied`, `login_failure`, `step_up_triggered`, `policy_updated`). |

## Seeding Demo Data on the Real Stack

Run `pnpm seed:demo` (requires a running Hardhat node, deployed contracts, and MongoDB configured in `apps/backend/.env`) to populate 8 separate Hardhat accounts across Admin, Issuer, Verifier, Approvers, Active/Pending/Suspended Members, credentials (valid, expiring, revoked), Normal/Sensitive/Critical resources, delegation links, audit logs, and an anchored integrity batch.

> Use separate Hardhat wallets for Admin (`#0`), Issuer (`#1`), Verifier (`#2`), and Member (`#5`) during demos to preserve strict workspace separation.
