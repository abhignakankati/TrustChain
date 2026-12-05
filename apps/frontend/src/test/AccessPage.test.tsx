import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { encodeBytes32String } from "ethers";
import { AccessPage } from "@/pages/AccessPage";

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

describe("AccessPage controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders resources across Normal, Sensitive, and Critical tiers and admin controls for admins", async () => {
    useIdentityMock.mockReturnValue({
      data: { status: "Active", role: "admin" },
      isLoading: false,
      error: null,
    });

    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === "/api/access/resources") {
        return {
          data: [
            { resourceId: encodeBytes32String("Public Wiki"), owner: "0x1", sensitivityLevel: "Normal" },
            { resourceId: encodeBytes32String("HR Records"), owner: "0x1", sensitivityLevel: "Sensitive", approver1: "0x2" },
            { resourceId: encodeBytes32String("Finance Vault"), owner: "0x1", sensitivityLevel: "Critical", approver1: "0x2", approver2: "0x3" },
          ],
        };
      }
      return { data: [] };
    });

    renderWithQuery(<AccessPage />);

    expect(await screen.findByText("Public Wiki")).toBeInTheDocument();
    expect(screen.getByText("HR Records")).toBeInTheDocument();
    expect(screen.getByText("Finance Vault")).toBeInTheDocument();
    expect(screen.getByText("Critical")).toBeInTheDocument();
    expect(screen.getByText(/Admin access controls/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Register resource/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Set attribute/i })).toBeInTheDocument();
  });

  it("flags off-chain-only resources and offers Register on-chain to admins", async () => {
    useIdentityMock.mockReturnValue({
      data: { status: "Active", role: "admin" },
      isLoading: false,
      error: null,
    });

    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === "/api/access/resources") {
        return {
          data: [
            {
              resourceId: encodeBytes32String("Public Wiki"),
              owner: "0x1",
              sensitivityLevel: "Normal",
              onChainExists: false,
            },
          ],
        };
      }
      return { data: [] };
    });

    renderWithQuery(<AccessPage />);

    expect(await screen.findByText(/Not on active chain/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Register on-chain/i })).toBeInTheDocument();
  });
});
