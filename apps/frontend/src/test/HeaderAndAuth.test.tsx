import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/context/AuthContext";
import { Header } from "@/components/layout/Header";

function createFakeJwt(sub: string): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({ sub, jti: "test-jti", exp: Math.floor(Date.now() / 1000) + 900 })
  );
  return `${header}.${payload}.sig`;
}

function renderHeader() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuthProvider>
          <Header />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Header and AuthContext MetaMask behavior", () => {
  let listeners: Record<string, Array<(...args: unknown[]) => void>>;
  let requestMock: ReturnType<typeof vi.fn<(args: { method: string; params?: unknown }) => Promise<unknown>>>;

  beforeEach(() => {
    listeners = {};
    requestMock = vi.fn(async ({ method }: { method: string }) => {
      if (method === "eth_chainId") return "0x7a69";
      return null;
    });

    window.ethereum = {
      request: requestMock,
      on: (event: string, cb: (...args: unknown[]) => void) => {
        listeners[event] = listeners[event] ?? [];
        listeners[event].push(cb);
      },
      removeListener: (event: string, cb: (...args: unknown[]) => void) => {
        listeners[event] = (listeners[event] ?? []).filter((fn) => fn !== cb);
      },
    };
  });

  it("renders TrustChain branding instead of Blockchain IAM", async () => {
    renderHeader();

    expect(screen.getByText("TrustChain")).toBeInTheDocument();
    expect(screen.queryByText(/Blockchain IAM/i)).not.toBeInTheDocument();
  });

  it("shows wrong-network banner and calls wallet_switchEthereumChain on click", async () => {
    requestMock.mockImplementation(async ({ method }: { method: string }) => {
      if (method === "eth_chainId") return "0x1";
      if (method === "wallet_switchEthereumChain") return null;
      return null;
    });

    renderHeader();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Wrong network detected/i);
    expect(alert).toHaveTextContent(/31337/);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Switch network/i }));

    expect(requestMock).toHaveBeenCalledWith({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0x7a69" }],
    });
  });

  it("automatically signs out when MetaMask switches accounts or chain", async () => {
    const addr1 = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
    const addr2 = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
    localStorage.setItem("iam_jwt", createFakeJwt(addr1.toLowerCase()));

    renderHeader();

    expect(await screen.findByRole("button", { name: /Sign out/i })).toBeInTheDocument();

    act(() => {
      listeners.accountsChanged?.forEach((cb) => cb([addr2]));
    });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Connect Wallet/i })).toBeInTheDocument();
    });
    expect(localStorage.getItem("iam_jwt")).toBeNull();

    localStorage.setItem("iam_jwt", createFakeJwt(addr1.toLowerCase()));
    const { unmount } = renderHeader();

    expect(await screen.findByRole("button", { name: /Sign out/i })).toBeInTheDocument();
    act(() => {
      listeners.chainChanged?.forEach((cb) => cb("0x1"));
    });

    await waitFor(() => {
      expect(localStorage.getItem("iam_jwt")).toBeNull();
    });
    unmount();
  });
});
