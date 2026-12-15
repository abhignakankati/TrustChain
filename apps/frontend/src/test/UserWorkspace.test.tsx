import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/api/client";
import { AuthProvider } from "@/context/AuthContext";
import { DashboardPage } from "@/features/user/pages/DashboardPage";
import { CredentialsPage } from "@/features/user/pages/CredentialsPage";
import { CredentialDetailPage } from "@/features/user/pages/CredentialDetailPage";
import { ApprovalsPage } from "@/features/user/pages/ApprovalsPage";
import { ActivityPage } from "@/features/user/pages/ActivityPage";
import { ProfilePage } from "@/features/user/pages/ProfilePage";
import { getApproverSignState } from "@/features/user/lib/approvalState";
import { SEED_ACCESS_REQUESTS, SEED_RESOURCES } from "@/mocks/seed";

beforeAll(() => {
  api.defaults.adapter = "fetch";
  server.listen({ onUnhandledFrame: "bypass" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderWithApp(ui: React.ReactNode, initialEntries = ["/"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("User Account & Enhanced Workspace", () => {
  it("renders DashboardPage with welcome account header, wallet preview, approvals alert, and SecurityPostureRing", async () => {
    renderWithApp(<DashboardPage />, ["/dashboard"]);

    expect(await screen.findByRole("heading", { name: /^Dashboard$/i })).toBeInTheDocument();
    expect(await screen.findByText(/Welcome back, Alice Mercer/i)).toBeInTheDocument();
    expect(await screen.findByText(/Review Approvals/i)).toBeInTheDocument();
    expect(await screen.findByRole("meter", { name: /Security posture score/i })).toBeInTheDocument();
    expect(screen.getByText("Wallet Preview")).toBeInTheDocument();
    expect(await screen.findByText("Active Credentials")).toBeInTheDocument();
  });

  it("renders CredentialsPage, flips a card, opens Quick QR dialog, and filters by status tab", async () => {
    renderWithApp(<CredentialsPage />, ["/credentials"]);

    expect((await screen.findAllByText("B.Tech Computer Science Degree")).length).toBeGreaterThan(0);
    expect(screen.getByText("Zero Trust Security Clearance")).toBeInTheDocument();

    const flipBtn = screen.getAllByRole("button", { name: /Flip details/i })[0];
    fireEvent.click(flipBtn);
    expect(screen.getAllByRole("button", { name: /^Front$/i })[0]).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: /^Front$/i })[0]);
    const qrBtns = screen.getAllByRole("button", { name: /Quick QR/i });
    fireEvent.click(qrBtns[0]);
    expect(await screen.findByText(/48-hour live verification link created/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Close/i }));

    fireEvent.click(screen.getByRole("tab", { name: /Revoked/i }));
    expect(screen.getByText(/Temporary Lab Access Pass/i)).toBeInTheDocument();
    expect(screen.queryByText("B.Tech Computer Science Degree")).not.toBeInTheDocument();
  });

  it("renders CredentialDetailPage with MerkleTreeView and Delegation Link Manager", async () => {
    renderWithApp(
      <Routes>
        <Route path="/credentials/:id" element={<CredentialDetailPage />} />
      </Routes>,
      ["/credentials/0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]
    );

    expect(await screen.findByRole("heading", { name: /B\.Tech Computer Science Degree/i })).toBeInTheDocument();
    expect(await screen.findByText(/Selective Disclosure Builder/i)).toBeInTheDocument();
    expect(screen.getByText(/Delegation Link Manager/i)).toBeInTheDocument();
  });

  it("renders ApprovalsPage with RiskGauge, AccessTierLadder, and on-chain sign-off buttons", async () => {
    renderWithApp(<ApprovalsPage />, ["/approvals"]);

    expect(await screen.findByRole("heading", { name: /Designated Approvals/i })).toBeInTheDocument();
    expect(await screen.findByText("Treasury Key Vault")).toBeInTheDocument();
    expect(await screen.findByRole("meter", { name: /Risk score/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Approve on-chain/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Deny/i })).toBeInTheDocument();
  });

  it("renders ActivityPage with contract filters and on-chain audit rows", async () => {
    renderWithApp(<ActivityPage />, ["/activity"]);

    expect(await screen.findByRole("heading", { name: /My Activity/i })).toBeInTheDocument();
    expect((await screen.findAllByText(/CredentialIssued/i)).length).toBeGreaterThan(0);
  });

  it("renders ProfilePage with identity details, approval authority, lifecycle diagram, and SIWE sessions", async () => {
    renderWithApp(<ProfilePage />, ["/profile"]);

    expect(await screen.findByRole("heading", { name: /Profile & Security/i })).toBeInTheDocument();
    expect(await screen.findByText("Alice Mercer")).toBeInTheDocument();
    expect(screen.getByText("alice@trustchain.demo")).toBeInTheDocument();
    expect(screen.getByText("Designated Approval Authority")).toBeInTheDocument();
    expect(screen.getByText("Active SIWE Sessions")).toBeInTheDocument();
    expect(screen.getByText("On-chain Identity Lifecycle")).toBeInTheDocument();
  });

  it("computes approver sign state for 1-of-2 partial approvals and stale off-chain requests", () => {
    const criticalRes = SEED_RESOURCES.find((r) => r.sensitivityLevel === "Critical")!;
    const pendingReq = SEED_ACCESS_REQUESTS.find((r) => r.resourceId === criticalRes.resourceId)!;

    const app1Signed = getApproverSignState(
      { ...pendingReq, approvedByApprover1: true, approvedByApprover2: false },
      criticalRes,
      criticalRes.approver1,
      false
    );
    expect(app1Signed.alreadySigned).toBe(true);
    expect(app1Signed.canApprove).toBe(false);
    expect(app1Signed.approveLabel).toBe("Signed (awaiting 2nd)");

    const app2Ready = getApproverSignState(
      { ...pendingReq, approvedByApprover1: true, approvedByApprover2: false },
      criticalRes,
      criticalRes.approver2,
      false
    );
    expect(app2Ready.alreadySigned).toBe(false);
    expect(app2Ready.canApprove).toBe(true);
    expect(app2Ready.approveLabel).toBe("Approve on-chain");

    const stale = getApproverSignState(
      { ...pendingReq, onChainExists: false },
      criticalRes,
      criticalRes.approver1,
      false
    );
    expect(stale.notOnChain).toBe(true);
    expect(stale.canApprove).toBe(false);
    expect(stale.canDeny).toBe(false);
    expect(stale.approveLabel).toBe("Not on active chain");
  });
});
