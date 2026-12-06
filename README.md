# TrustChain — Decentralized Identity & Zero Trust Security Framework

> Originally scaffolded as *Blockchain-Based Identity and Access Management (IAM) System*.

A blockchain-based Identity and Access Management system for secure credential
verification and controlled resource access, built as a production-quality
prototype for an organizational (academic-style) environment.

## Overview

This system replaces fragmented, centrally-trusted identity workflows with a
hybrid on-chain/off-chain architecture: identity proofs, credential hashes,
role/attribute-based access rules, and immutable audit logs live on-chain,
while full documents and personal data remain in protected off-chain storage.

## Core Capabilities

- Identity registration and admin-approved activation
- Credential issuance, revocation, and expiry management
- Role-Based + Attribute-Based Access Control (RBAC + ABAC)
- Delegated verification for internal/external verifiers
- Risk-based access flags and dual-approval for sensitive resources
- Immutable, tamper-evident audit logging
- Document hashing with IPFS-based off-chain storage

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, TypeScript, TailwindCSS, ShadCN UI, React Query, React Hook Form, Zod |
| Backend | Node.js, Express, TypeScript, MongoDB, Mongoose, JWT, Passport, Multer, Winston |
| Blockchain | Solidity, OpenZeppelin, Hardhat, Ethers.js v6, MetaMask |
| Storage | IPFS (Pinata) |
| DevOps | Docker, Docker Compose, GitHub Actions, Render, Vercel, MongoDB Atlas |

## Repository Structure

\`\`\`
apps/
  frontend/       React application
  backend/        Express API server
contracts/        Hardhat project (Solidity smart contracts)
packages/
  shared/         Shared TypeScript types, Zod schemas, contract ABIs
docs/             SRS, SDD, API docs, deployment/user/admin manuals
\`\`\`

## Development Status

Active full-stack TrustChain console with isolated role workspaces, Zero Trust continuous verification, Merkle audit anchoring, and selective disclosure verification links. See [docs/API_ENDPOINTS.md](docs/API_ENDPOINTS.md) for the complete API reference.

## Getting Started (Local Hardhat + MongoDB)

1. **Install dependencies**:
   ```bash
   pnpm install
   ```
2. **Start local Hardhat chain & deploy contracts**:
   ```bash
   pnpm contracts:node
   ```
3. **Seed demo data (optional, for local presentation)**:
   ```bash
   pnpm seed:demo
   ```
4. **Run Backend & Frontend**:
   - Ensure `SIWE_DOMAIN=localhost:5173` in `apps/backend/.env` and MetaMask is switched to Hardhat Local (`Chain ID 31337`).
   ```bash
   pnpm dev:backend
   pnpm dev:frontend
   ```
5. **Run Full Verification Suite**:
   ```bash
   pnpm test          # 85 contract + 11 backend + 39 frontend tests
   pnpm lint          # oxlint across packages
   pnpm build:backend
   pnpm build:frontend
   ```

## Role Workspaces

- **Public & Onboarding**: `/`, `/check`, `/verify/:token`, `/register`, `/pending`, `/blocked`
- **Member Workspace (`user`)**: `/dashboard`, `/credentials`, `/credentials/:id`, `/access`, `/activity`, `/profile`
- **Issuer Studio (`issuer`)**: `/issuer`, `/issuer/registry`
- **Admin & Security Console (`admin`)**: `/admin`, `/admin/users`, `/admin/access`, `/admin/audit`, `/admin/security`, `/admin/health`
- **Verifier Desk (`verifier`)**: `/verifier`, `/verifier/history`

## License

TBD

## Module Progress
- [x] Module 0: Repository, tooling, monorepo scaffold
- [x] Module 1: IdentityContract — registration, approval, lifecycle, RBAC (22/22 tests passing)
- [x] Module 2: CredentialContract — issuance, revocation, expiry (50/50 tests passing)
- [x] Module 3: AccessControlContract — RBAC + ABAC, 3-tier approval (85/85 tests passing)
- [x] Module 4: Backend Foundation + Event Indexer — live event indexing verified end-to-end (AuditLogContract merged into this module as an event-based indexer instead of a redundant on-chain contract — see docs/module-04)
- [x] Module 5: Auth (SIWE + JWT) — full login flow verified end-to-end
- [x] Module 6: User/Identity API — full registration-to-approval loop verified live
- [x] Module 7: Credential API — real IPFS upload + on-chain issuance verified live
- [x] Module 8: Access Request/Approval Workflow API — Normal + Sensitive tiers verified live
- [x] Module 9: Delegated Verification API — full lifecycle verified live, no auth required for external verifiers
- [x] Module 10: Audit Log Query API — fixed a real case-sensitivity bug, verified live
- [x] Module 11: Security Hardening — resilience fix (avoided reconnect storm), rate limiting, validation fixes, dependency audit (0 vulns in production deps)
- [x] Module 12 (M0): Zero Trust route coverage, 15m JWT + rotating refresh tokens & `jti` revocation, MetaMask event reactivity & network prompt, RPC resilience + `/health`, TrustChain rebrand, and Vitest test harnesses (`85` contract + `11` backend + `39` frontend tests across F0–F6)
- [x] Milestones F0–F6: Design tokens, dark mode, ShadCN UI, isolated role workspaces (`User`, `Issuer`, `Admin`, `Verifier`, `Public`), Merkle tree visualizations, RiskGauge simulator, `axe-core` accessibility & Playwright E2E coverage
