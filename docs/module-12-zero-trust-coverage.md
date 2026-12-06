# Module 12 (Milestone M0): Zero Trust Coverage, Token Rotation, Resilience, and Test Harness

**Branch:** `fix/zero-trust-coverage`  
**Milestone:** M0

## 1. Purpose

Close the security, branding, resilience, and testing gaps identified between the early prototype (`Modules 0–11` + initial frontend) and the TrustChain Zero Trust architecture before building M1–M9 features.

## 2. Changes and Design Decisions

### Zero Trust Route Coverage
- **Live on-chain checks on all protected routes:** Added `requireActiveIdentity` to `GET /api/access/resources`, `GET /api/access/resources/:resourceId`, `GET /api/credentials/mine`, `GET /api/credentials/issued`, and `GET /api/users/pending`.
  - *Note on real code vs. initial prompt:* The prompt mentioned four routes (listing `resources`, `resources/:id`, and `credentials/mine`), whereas the codebase uses `:resourceId` and also had `GET /api/credentials/issued` and `GET /api/users/pending` checking `requireRole` without `requireActiveIdentity`. Because `IdentityContract.suspendIdentity` and `revokeIdentity` change `identity.status` without stripping OpenZeppelin roles, `requireActiveIdentity` was added to all five endpoints.
- **Explicit allowlist (`apps/backend/src/routes/allowlist.ts`):** Documents every route that intentionally skips `requireActiveIdentity`:
  - `GET /health`
  - `GET /api/auth/nonce`
  - `POST /api/auth/verify`
  - `POST /api/auth/refresh`
  - `POST /api/auth/logout`
  - `POST /api/users/register-intent`
  - `GET /api/users/me` (kept JWT-only so `Pending` users can view their registration status)
  - `GET /api/delegation/verify/:token` (public external verifier endpoint)
- **Automated enforcement:** `routeCoverage.test.ts` walks Express 5's `app.router.stack` and fails the build if any registered route is neither protected by `requireActiveIdentity` nor on `ZERO_TRUST_ALLOWLIST`, or if any mounted sub-router is unregistered.

### Short-Lived JWTs, Rotating Refresh Tokens, and Server-Side Revocation
- **Access token TTL:** Reduced default `JWT_EXPIRY` from `1h` to `15m`, embedding unique `jti` (JWT ID) and `fid` (token family ID) claims.
- **Refresh token rotation (`RefreshToken` model):** 8-hour default TTL (`REFRESH_TOKEN_EXPIRY`), stored in MongoDB only as an HMAC-SHA256 hash keyed with `SERVER_SALT`. Each `POST /api/auth/refresh` atomically marks the previous refresh token as `used` and issues a replacement in the same `familyId`.
- **Reuse detection:** Presenting a previously used or revoked refresh token revokes the entire `familyId` in MongoDB and returns `401`.
- **Server-side revocation (`RevokedToken` model):** `POST /api/auth/logout` adds the access token's `jti` to a TTL-indexed denylist checked in Passport's `JwtStrategy` and revokes the associated refresh token family.
- **Trade-off:** Checking `RevokedToken.exists({ jti })` adds one indexed MongoDB lookup per authenticated request, trading negligible latency for immediate session revocation on sign-out.

### Frontend Auth, Network Prompt, and TrustChain Rebrand
- **MetaMask account/chain reactivity (`AuthContext.tsx`):** Subscribes to `accountsChanged` and `chainChanged`, automatically signing out and clearing the React Query cache on wallet switch, disconnect, or chain change.
- **Wrong-network banner (`Header.tsx`):** Detects chain mismatch against `EXPECTED_CHAIN_ID` and offers a one-click `Switch network` button calling `wallet_switchEthereumChain`.
- **Single-flight token refresh (`api.ts`):** Intercepts `401` responses on non-auth routes and coalesces concurrent refresh calls into one `POST /api/auth/refresh` request so parallel requests do not trigger refresh-token reuse detection.
- **File input reset (`IssuerPage.tsx`):** Added an explicit `fileInputRef` reset alongside the existing `formKey` remount after credential issuance.
- **Rebrand:** Updated header, page `<title>`, home heading, SIWE statement (`"Sign in to TrustChain"`), and backend helper scripts from `Blockchain IAM` to `TrustChain`.

### RPC Resilience and `/health`
- **Safe startup & backoff (`blockchainListener.ts`):** Replaced unguarded `WebSocketProvider` initialization with a lightweight `fetch` JSON-RPC `eth_blockNumber` pre-flight probe (`getChainHealth`) and single-timer exponential backoff (`5s` to `60s` max). This prevents startup crashes and reconnect storms when the Hardhat/RPC node is down.
- **Health endpoint (`GET /health`):** Returns HTTP `200` (`status: "ok"` or `"degraded"` when RPC is unreachable) or `503` (`status: "error"` when MongoDB is disconnected) with `database` and `chain` status details.

### Test Harness
- **Backend:** Vitest + Supertest + `mongodb-memory-server` (`apps/backend/vitest.config.ts`).
- **Frontend:** Vitest + jsdom + React Testing Library (`apps/frontend/vitest.config.ts`).
- **Root script:** `pnpm test` runs contracts, backend, and frontend test suites sequentially.

## 3. Known Limitations
- Local `.env` files in developer workspaces are gitignored and not modified automatically; existing local `apps/backend/.env` files with `JWT_EXPIRY=1h` should be updated to `JWT_EXPIRY=15m` (matching `.env.example`) to enforce the 15-minute TTL locally.
- The `wallet_switchEthereumChain` call assumes the target network (e.g. Hardhat `31337`) is already added in MetaMask; adding `wallet_addEthereumChain` fallback on error `4902` can be added if needed.
- `apps/backend` does not currently have an ESLint/oxlint script configured (`pnpm -r lint` runs `apps/frontend` lint only).
