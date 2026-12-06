import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "@/mocks/server";
import { api } from "@/api/client";
import { AuthProvider } from "@/context/AuthContext";
import { IssuerPage } from "@/features/issuer/pages/IssuerPage";
import { IssuedRegistryPage } from "@/features/issuer/pages/IssuedRegistryPage";

beforeAll(() => {
  api.defaults.adapter = "fetch";
  server.listen({ onUnhandledFrame: "bypass" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function renderWithIssuerApp(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthProvider>{ui}</AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Milestone F3 Issuer Studio & Registry", () => {
  it("renders IssuerPage KPIs, guided 3-step wizard, validation, and preset claim templates", async () => {
    renderWithIssuerApp(<IssuerPage />);

    expect(await screen.findByRole("heading", { name: /Issue Credentials/i })).toBeInTheDocument();
    expect(await screen.findByText("B.Tech Computer Science Degree")).toBeInTheDocument();

    // Validation before advancing to Step 2
    fireEvent.click(screen.getByRole("button", { name: /Next: Document & Claims/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid Ethereum wallet address/i);

    // Fill recipient and apply preset
    fireEvent.change(screen.getByLabelText(/Recipient Wallet Address/i), {
      target: { value: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Preset: Security Clearance/i }));
    expect(screen.getByLabelText(/Credential Type/i)).toHaveValue("Zero Trust Security Clearance");

    // Advance to Step 2 and inspect structured claims builder
    fireEvent.click(screen.getByRole("button", { name: /Next: Document & Claims/i }));
    expect(await screen.findByText(/Selective Disclosure Claims/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue("clearanceLevel")).toBeInTheDocument();
  });

  it("renders IssuedRegistryPage with DataTable, status filters, claims dialog, and revoke confirmation", async () => {
    renderWithIssuerApp(<IssuedRegistryPage />);

    expect(await screen.findByRole("heading", { name: /Issued Registry/i })).toBeInTheDocument();
    expect((await screen.findAllByText("B.Tech Computer Science Degree")).length).toBeGreaterThan(0);

    // Open Claims dialog
    const claimsBtns = screen.getAllByRole("button", { name: /Claims \(/i });
    fireEvent.click(claimsBtns[0]);
    expect(await screen.findByRole("heading", { name: /Claims & Merkle Root/i })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /^Close$/i })[0]);

    // Open Revoke confirmation
    const revokeBtns = screen.getAllByRole("button", { name: /^Revoke$/i });
    fireEvent.click(revokeBtns[0]);
    expect(await screen.findByRole("heading", { name: /Revoke "/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Revoke on-chain/i })).toBeInTheDocument();
  });
});
