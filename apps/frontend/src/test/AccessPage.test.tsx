import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/api/client";
import { AuthProvider } from "@/context/AuthContext";
import { AccessPage } from "@/features/user/pages/AccessPage";

beforeAll(() => {
  api.defaults.adapter = "fetch";
  server.listen({ onUnhandledFrame: "bypass" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderAccessPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthProvider>
          <AccessPage />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("AccessPage (Member & Approver workspace)", () => {
  it("renders resources across Normal, Sensitive, and Critical tiers without admin registration forms", async () => {
    renderAccessPage();

    expect(await screen.findByText("Campus Knowledge Base")).toBeInTheDocument();
    expect(screen.getByText("HR & Transcripts API")).toBeInTheDocument();
    expect(screen.getByText("Treasury Key Vault")).toBeInTheDocument();

    // Ensure admin resource creation forms do not leak into User workspace
    expect(screen.queryByText(/Admin access controls/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Register resource/i })).not.toBeInTheDocument();

    // Tier filter works
    fireEvent.click(screen.getByRole("button", { name: "Critical" }));
    expect(screen.getByText("Treasury Key Vault")).toBeInTheDocument();
    expect(screen.queryByText("Campus Knowledge Base")).not.toBeInTheDocument();
  });

  it("opens the JIT Request Access dialog with RiskGauge preview and duration selector", async () => {
    renderAccessPage();

    expect(await screen.findByText("Campus Knowledge Base")).toBeInTheDocument();
    const requestButtons = screen.getAllByRole("button", { name: /Extend \/ Re-request|Request access/i });
    fireEvent.click(requestButtons[0]);

    expect(await screen.findByRole("heading", { name: /Request Just-in-Time Access/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Requested Grant Duration/i)).toBeInTheDocument();
    expect(await screen.findByRole("meter", { name: /Risk score/i })).toBeInTheDocument();
  });

  it("switches to My Grants & Requests and Waiting for Your Approval tabs", async () => {
    renderAccessPage();

    expect(await screen.findByText("Campus Knowledge Base")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /My Grants/i }));
    expect(await screen.findByText("Active Time-Bounded Grants")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Waiting for Your Approval/i }));
    expect(await screen.findByRole("button", { name: /Approve on-chain/i })).toBeInTheDocument();
  });
});
