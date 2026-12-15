import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/lib/api";
import { AuthProvider } from "@/context/AuthContext";
import { HomePage } from "@/features/public/pages/HomePage";
import { CheckPage } from "@/features/public/pages/CheckPage";
import { VerifyPage } from "@/features/public/pages/VerifyPage";
import { RegisterPage } from "@/features/public/pages/RegisterPage";
import { PendingPage } from "@/features/public/pages/PendingPage";
import { BlockedPage } from "@/features/public/pages/BlockedPage";
import { HowItWorksFlow } from "@/components/shared/HowItWorksFlow";
import { IdentityLifecycleDiagram } from "@/components/shared/IdentityLifecycleDiagram";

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

describe("Milestone F1 Public & Onboarding pages", () => {
  it("switches steps in HowItWorksFlow and highlights active state in IdentityLifecycleDiagram", () => {
    render(
      <div>
        <HowItWorksFlow />
        <IdentityLifecycleDiagram currentStatus="Pending" />
      </div>
    );

    expect(screen.getByText(/Step 01 · Register/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /03.*Issue/i }));
    expect(screen.getByText(/Step 03 · Issue/i)).toBeInTheDocument();
    expect(screen.getByText(/Current state \(Pending\)/i)).toBeInTheDocument();
  });

  it("renders HomePage with live stats, How-It-Works, Check CTA, and quick verify link form", async () => {
    renderWithApp(<HomePage />);
    expect(screen.getByRole("heading", { name: /TrustChain/i, level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Check Document Integrity/i })).toHaveAttribute("href", "/check");
    expect(screen.getByLabelText(/Paste verification link or token/i)).toBeInTheDocument();
    expect(await screen.findByText("42")).toBeInTheDocument();
    expect(screen.getByText("128")).toBeInTheDocument();
  });

  it("renders CheckPage with local-hashing privacy notice and prefills expected hash from query param", () => {
    renderWithApp(<CheckPage />, ["/check?hash=0xabcdef123456"]);
    expect(screen.getByRole("heading", { name: /Document Integrity Checker/i })).toBeInTheDocument();
    expect(screen.getByText(/never leaves your device/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue("0xabcdef123456")).toBeInTheDocument();
  });

  it("renders VerifyPage for valid and invalid delegation tokens", async () => {
    renderWithApp(
      <Routes>
        <Route path="/verify/:token" element={<VerifyPage />} />
      </Routes>,
      ["/verify/demo-valid-token"]
    );

    expect(await screen.findByRole("heading", { name: /Valid credential/i })).toBeInTheDocument();
    expect(screen.getByText(/B\.Tech Computer Science Degree/i)).toBeInTheDocument();
    expect(screen.getByText(/Selective Disclosure Claims/i)).toBeInTheDocument();
  });

  it("renders VerifyPage Not valid state on revoked token", async () => {
    renderWithApp(
      <Routes>
        <Route path="/verify/:token" element={<VerifyPage />} />
      </Routes>,
      ["/verify/demo-revoked-token"]
    );

    expect(await screen.findByRole("heading", { name: /Not valid/i })).toBeInTheDocument();
    expect(screen.getByText(/has been revoked/i)).toBeInTheDocument();
  });

  it("validates RegisterPage 3-step wizard and renders PendingPage & BlockedPage", async () => {
    renderWithApp(<RegisterPage />);
    const nextBtn = screen.getByRole("button", { name: /Review privacy/i });
    expect(nextBtn).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText("Alice Mercer"), { target: { value: "Alice Mercer" } });
    fireEvent.change(screen.getByPlaceholderText("alice@university.edu"), {
      target: { value: "alice@university.edu" },
    });

    await vi.waitFor(() => {
      expect(nextBtn).not.toBeDisabled();
    });
    fireEvent.click(nextBtn);
    expect(await screen.findByText(/Zero PII on the blockchain/i)).toBeInTheDocument();

    renderWithApp(<PendingPage />);
    expect(screen.getByRole("heading", { name: /Pending Admin Approval/i })).toBeInTheDocument();
    expect(await screen.findByText("alice@trustchain.demo")).toBeInTheDocument();

    renderWithApp(<BlockedPage />);
    expect(screen.getByRole("heading", { name: /Identity Temporarily Suspended/i })).toBeInTheDocument();
  });
});
