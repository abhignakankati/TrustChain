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
import { ActivityPage } from "@/features/user/pages/ActivityPage";
import { ProfilePage } from "@/features/user/pages/ProfilePage";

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

describe("Milestone F2 User Workspace", () => {
  it("renders DashboardPage with SecurityPostureRing, active grants, and KPI cards", async () => {
    renderWithApp(<DashboardPage />, ["/dashboard"]);

    expect(await screen.findByRole("heading", { name: /^Dashboard$/i })).toBeInTheDocument();
    expect(await screen.findByRole("meter", { name: /Security posture score/i })).toBeInTheDocument();
    expect(screen.getByText("Security Posture Score")).toBeInTheDocument();
    expect(await screen.findByText("Active Credentials")).toBeInTheDocument();
  });

  it("renders CredentialsPage, flips a card, and filters by status tab", async () => {
    renderWithApp(<CredentialsPage />, ["/credentials"]);

    expect(await screen.findByText("B.Tech Computer Science Degree")).toBeInTheDocument();
    expect(screen.getByText("Zero Trust Security Clearance")).toBeInTheDocument();

    const flipBtn = screen.getAllByRole("button", { name: /Flip details/i })[0];
    fireEvent.click(flipBtn);
    expect(screen.getAllByRole("button", { name: /^Front$/i })[0]).toBeInTheDocument();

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

  it("renders ActivityPage with contract filters and on-chain audit rows", async () => {
    renderWithApp(<ActivityPage />, ["/activity"]);

    expect(await screen.findByRole("heading", { name: /My Activity/i })).toBeInTheDocument();
    expect((await screen.findAllByText(/CredentialIssued/i)).length).toBeGreaterThan(0);
  });

  it("renders ProfilePage with identity overview, lifecycle diagram, and SIWE sessions", async () => {
    renderWithApp(<ProfilePage />, ["/profile"]);

    expect(await screen.findByRole("heading", { name: /Profile & Security/i })).toBeInTheDocument();
    expect(await screen.findByText("Alice Mercer")).toBeInTheDocument();
    expect(await screen.findByText("Active SIWE Sessions")).toBeInTheDocument();
    expect(screen.getByText("On-chain Identity Lifecycle")).toBeInTheDocument();
  });
});
