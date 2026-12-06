import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminPage } from "@/features/admin/pages/AdminPage";

const useIdentityMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266" }),
}));

vi.mock("@/hooks/useIdentity", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useIdentity")>("@/hooks/useIdentity");
  return {
    ...actual,
    useIdentity: () => useIdentityMock(),
  };
});

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

import { api } from "@/lib/api";

function renderWithQuery(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("AdminPage states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prompts an inactive bootstrap admin to register and activate their on-chain identity", () => {
    useIdentityMock.mockReturnValue({
      data: { status: "None", role: "admin" },
      isLoading: false,
      error: null,
    });

    renderWithQuery(<AdminPage />);
    expect(screen.getByRole("heading", { name: /Activate admin identity/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Register & activate admin identity/i })).toBeInTheDocument();
  });

  it("renders API error instead of a blank screen when /api/users/pending fails", async () => {
    useIdentityMock.mockReturnValue({
      data: { status: "Active", role: "admin" },
      isLoading: false,
      error: null,
    });
    vi.mocked(api.get).mockRejectedValueOnce({
      response: { data: { error: "Identity is not active" } },
    });

    renderWithQuery(<AdminPage />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Identity is not active");
  });
});
