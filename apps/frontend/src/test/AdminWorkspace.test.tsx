import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/api/client";
import { AuthProvider } from "@/context/AuthContext";
import { AdminUsersPage } from "@/features/admin/pages/AdminUsersPage";
import { AdminAccessPage } from "@/features/admin/pages/AdminAccessPage";
import { AdminAuditPage } from "@/features/admin/pages/AdminAuditPage";
import { AdminSecurityPage } from "@/features/admin/pages/AdminSecurityPage";
import { AdminHealthPage } from "@/features/admin/pages/AdminHealthPage";

beforeAll(() => {
  api.defaults.adapter = "fetch";
  server.listen({ onUnhandledFrame: "bypass" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderWithAdminApp(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Milestone F4 Admin & Security Console", () => {
  it("renders AdminUsersPage with user table, filters, Grant Role modal, and StepUp suspend check", async () => {
    renderWithAdminApp(<AdminUsersPage />);

    expect(await screen.findByRole("heading", { name: /Users & Roles/i })).toBeInTheDocument();
    expect((await screen.findAllByText("Alice Mercer")).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: /Grant role/i })[0]);
    expect(await screen.findByRole("heading", { name: /Grant On-chain Role/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));

    fireEvent.click(screen.getAllByRole("button", { name: /^Suspend$/i })[0]);
    expect(await screen.findByRole("heading", { name: /Step-up verification required/i })).toBeInTheDocument();
  });

  it("renders AdminAccessPage with Register resource, Set attribute, resources list, and grants", async () => {
    renderWithAdminApp(<AdminAccessPage />);

    expect(await screen.findByRole("heading", { name: /Resources & Access Controls/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Register resource/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Set attribute/i })).toBeInTheDocument();
    expect((await screen.findAllByText("Campus Knowledge Base")).length).toBeGreaterThan(0);
  });

  it("renders AdminAuditPage with Merkle batch chain and verifies chain via /integrity/check", async () => {
    renderWithAdminApp(<AdminAuditPage />);

    expect(await screen.findByRole("heading", { name: /Audit & Merkle Integrity/i })).toBeInTheDocument();
    expect(await screen.findByText("batch-001")).toBeInTheDocument();
    expect(screen.getByText("batch-003")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Verify Merkle Chain/i }));
    expect(await screen.findAllByText("Verified")).not.toHaveLength(0);
  });

  it("renders AdminSecurityPage with policy editor, simulator RiskGauge, and security events", async () => {
    renderWithAdminApp(<AdminSecurityPage />);

    expect(await screen.findByRole("heading", { name: /Security & Policy Engine/i })).toBeInTheDocument();
    expect(await screen.findByRole("meter", { name: /Risk score/i })).toBeInTheDocument();
    expect(await screen.findByText(/Expired SIWE nonce rejected/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Save Zero Trust Policy/i }));
    expect(await screen.findByRole("heading", { name: /Step-up verification required/i })).toBeInTheDocument();
  });

  it("renders AdminHealthPage with database, RPC chain height, and analytics chart", async () => {
    renderWithAdminApp(<AdminHealthPage />);

    expect(await screen.findByRole("heading", { name: /System Health & Telemetry/i })).toBeInTheDocument();
    expect(await screen.findByText("Block #94")).toBeInTheDocument();
    expect(screen.getByText("Access Requests by Sensitivity Tier")).toBeInTheDocument();
  });
});
