import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/api/client";
import { AuthProvider } from "@/context/AuthContext";
import { VerifierPage } from "@/features/verifier/pages/VerifierPage";
import { VerifierHistoryPage } from "@/features/verifier/pages/VerifierHistoryPage";

beforeAll(() => {
  api.defaults.adapter = "fetch";
  server.listen({ onUnhandledFrame: "bypass" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderVerifierApp(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Milestone F5 Verifier Workspace", () => {
  it("verifies valid and revoked delegation links inline with Merkle selective disclosure and file integrity checker", async () => {
    renderVerifierApp(<VerifierPage />);

    expect(await screen.findByRole("heading", { name: /Verifier Desk/i })).toBeInTheDocument();

    const input = screen.getByLabelText(/Share link or verification token/i);
    fireEvent.change(input, { target: { value: "https://localhost:5173/verify/demo-valid-token" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify credential/i }));

    expect(await screen.findByRole("heading", { name: /Valid credential/i })).toBeInTheDocument();
    expect(screen.getByText(/B\.Tech Computer Science Degree/i)).toBeInTheDocument();
    expect(screen.getByText("Selective Disclosure Claims")).toBeInTheDocument();
    expect(screen.getByText(/Verify Physical \/ PDF Document Integrity/i)).toBeInTheDocument();

    // Now test a revoked link
    fireEvent.change(input, { target: { value: "demo-revoked-token" } });
    fireEvent.click(screen.getByRole("button", { name: /Verify credential/i }));
    expect(await screen.findByRole("heading", { name: /Not valid/i })).toBeInTheDocument();
  });

  it("supports batch verification across multiple tokens", async () => {
    renderVerifierApp(<VerifierPage />);

    fireEvent.click(screen.getByRole("tab", { name: /Batch Audit/i }));
    const textarea = await screen.findByLabelText(/Batch verification links or tokens/i);
    fireEvent.change(textarea, { target: { value: "demo-valid-token\ndemo-revoked-token" } });
    fireEvent.click(screen.getByRole("button", { name: /Run batch verification/i }));

    expect(await screen.findByText("demo-valid-token")).toBeInTheDocument();
    expect(screen.getByText("demo-revoked-token")).toBeInTheDocument();
  });

  it("renders VerifierHistoryPage with outcome filter pills and DataTable", async () => {
    renderVerifierApp(<VerifierHistoryPage />);

    expect(await screen.findByRole("heading", { name: /Verification History/i })).toBeInTheDocument();
    expect((await screen.findAllByText(/B\.Tech Computer Science Degree/i)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Rejected" }));
    expect((await screen.findAllByText(/Temporary Lab Access Pass/i)).length).toBeGreaterThan(0);
  });
});
