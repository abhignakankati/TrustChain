import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/lib/api";
import { ThemeProvider } from "@/context/ThemeContext";
import { StatusPill } from "@/components/shared/StatusPill";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { RiskGauge, getRiskDecision } from "@/components/shared/RiskGauge";
import { TransactionStepper } from "@/components/shared/TransactionStepper";
import { MerkleTreeView } from "@/components/shared/MerkleTreeView";
import { HashChainView } from "@/components/shared/HashChainView";
import { DataTable } from "@/components/shared/DataTable";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { NotFoundPage } from "@/features/public/pages/NotFoundPage";
import { getNavGroupsForUser } from "@/components/layout/navigation";
import { formatChainError } from "@/chain/contracts";
import { SEED_AUDIT_LOGS, SEED_CREDENTIALS, SEED_INTEGRITY_BATCHES } from "@/mocks/seed";
import { fetchSystemStats } from "@/api/users";
import { fetchSystemHealth } from "@/api/auth";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import type { AuditLogEntry } from "@/api/schemas";

beforeAll(() => server.listen({ onUnhandledFrame: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("Foundation shared components", () => {
  it("renders StatusPill and RoleBadge with accessible labels", () => {
    render(
      <div>
        <StatusPill status="Active" />
        <StatusPill status="Revoked" />
        <StatusPill status="Pending" />
        <RoleBadge role="admin" />
        <RoleBadge role="issuer" />
      </div>
    );
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Revoked")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Issuer")).toBeInTheDocument();
  });

  it("computes RiskGauge decisions and renders meter attributes", () => {
    expect(getRiskDecision(20)).toBe("Allow");
    expect(getRiskDecision(50)).toBe("Step-up");
    expect(getRiskDecision(85)).toBe("Deny");

    render(<RiskGauge score={78} signals={["Critical resource tier"]} />);
    const meter = screen.getByRole("meter");
    expect(meter).toHaveAttribute("aria-valuenow", "78");
    expect(screen.getByText(/Decision: Deny/i)).toBeInTheDocument();
    expect(screen.getByText("Critical resource tier")).toBeInTheDocument();
  });

  it("renders TransactionStepper stages, tx hash, and retry callback", () => {
    let retried = false;
    render(
      <TransactionStepper
        stage="error"
        failedAtStage="confirming"
        txHash="0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef"
        error="Transaction reverted"
        onRetry={() => {
          retried = true;
        }}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Transaction reverted");
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(retried).toBe(true);
  });

  it("toggles selective disclosure claims in MerkleTreeView", () => {
    const claims = SEED_CREDENTIALS[0].claims ?? [];
    render(<MerkleTreeView claims={claims} merkleRoot={SEED_CREDENTIALS[0].merkleRoot} />);
    expect(screen.getByText(/2 of 5 disclosed/i)).toBeInTheDocument();

    const gpaSwitch = screen.getByRole("switch", { name: /Disclose CGPA/i });
    fireEvent.click(gpaSwitch);
    expect(screen.getByText(/3 of 5 disclosed/i)).toBeInTheDocument();
    expect(screen.getByText("9.24 / 10.0")).toBeInTheDocument();
  });

  it("renders HashChainView batches and DataTable filtering", () => {
    const columns: LegacyColumnDef<AuditLogEntry, unknown>[] = [
      { accessorKey: "contractName", header: "Contract" },
      { accessorKey: "eventName", header: "Event" },
    ];
    render(
      <div>
        <HashChainView batches={SEED_INTEGRITY_BATCHES} />
        <DataTable data={SEED_AUDIT_LOGS} columns={columns} searchPlaceholder="Search logs..." />
      </div>
    );
    expect(screen.getByText("batch-001")).toBeInTheDocument();
    expect(screen.getByText("IdentityApproved")).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText("Search logs...");
    fireEvent.change(searchInput, { target: { value: "CredentialIssued" } });
    expect(screen.getByText("CredentialIssued")).toBeInTheDocument();
    expect(screen.queryByText("IdentityApproved")).not.toBeInTheDocument();
  });

  it("catches child errors in ErrorBoundary and renders NotFoundPage", () => {
    const Bomb = () => {
      throw new Error("Boom");
    };
    render(
      <MemoryRouter>
        <ThemeProvider>
          <ErrorBoundary routeLabel="Test Route">
            <Bomb />
          </ErrorBoundary>
          <NotFoundPage />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
    expect(screen.getByRole("heading", { name: /Page not found/i })).toBeInTheDocument();
  });

  it("validates API responses through MSW and Zod schemas", async () => {
    const qc = new QueryClient();
    expect(qc).toBeDefined();
    api.defaults.adapter = "fetch";
    const [stats, health] = await Promise.all([fetchSystemStats(), fetchSystemHealth()]);
    expect(stats.activeIdentities).toBe(42);
    expect(health.status).toBe("ok");
  });

  it("keeps admin, issuer, verifier, and user navigation strictly separated", () => {
    const userNav = getNavGroupsForUser({ isAuthenticated: true, status: "Active", role: "user" }).flatMap((g) =>
      g.items.map((i) => i.to)
    );
    const adminNav = getNavGroupsForUser({ isAuthenticated: true, status: "Active", role: "admin" }).flatMap((g) =>
      g.items.map((i) => i.to)
    );
    const issuerNav = getNavGroupsForUser({ isAuthenticated: true, status: "Active", role: "issuer" }).flatMap((g) =>
      g.items.map((i) => i.to)
    );
    const verifierNav = getNavGroupsForUser({ isAuthenticated: true, status: "Active", role: "verifier" }).flatMap((g) =>
      g.items.map((i) => i.to)
    );

    expect(userNav).not.toContain("/admin");
    expect(userNav).not.toContain("/issuer");
    expect(adminNav).toEqual(expect.arrayContaining(["/admin"]));
    expect(adminNav).not.toContain("/dashboard");
    expect(adminNav).not.toContain("/credentials");
    expect(issuerNav).toEqual(expect.arrayContaining(["/issuer"]));
    expect(issuerNav).not.toContain("/dashboard");
    expect(verifierNav).toEqual(expect.arrayContaining(["/verifier"]));
    expect(verifierNav).not.toContain("/admin");
  });

  it("maps HTTP errors to friendly user-facing messages without raw status codes", () => {
    expect(formatChainError({ response: { status: 403 } })).toBe("This is not available for your account.");
    expect(formatChainError({ response: { status: 404 } })).toBe("The requested record was not found.");
    expect(formatChainError({ response: { status: 429 } })).toMatch(/wait a moment/i);
    expect(formatChainError({ response: { status: 503 } })).toMatch(/retry/i);
  });
});
