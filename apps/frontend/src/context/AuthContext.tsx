import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import { BrowserProvider, getAddress, type Eip1193Provider } from "ethers";
import { SiweMessage } from "siwe";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { EXPECTED_CHAIN_ID } from "@/lib/contracts";
import { IS_DEMO_MODE } from "@/api/client";
import { MOCK_WALLET_PRESETS } from "@/chain/contracts";
import { getPreferredEthereumProvider, subscribeEip6963Wallets, type DiscoveredWallet } from "@/chain/wallets";
import type { Role } from "@/api/schemas";

interface EthereumProviderWithEvents extends Eip1193Provider {
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

interface AuthState {
  address: string | null;
  isAuthenticated: boolean;
  isConnecting: boolean;
  chainId: number | null;
  isWrongNetwork: boolean;
  error: string | null;
  discoveredWallets: DiscoveredWallet[];
  activeRoleOverride: Role | null;
}

interface AuthContextValue extends AuthState {
  isMockMode: boolean;
  connectAndSignIn: () => Promise<void>;
  connectWithProvider: (provider: Eip1193Provider) => Promise<void>;
  connectDemoWallet: (walletAddress?: string) => Promise<void>;
  switchNetwork: () => Promise<void>;
  setActiveRoleOverride: (role: Role | null) => void;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

declare global {
  interface Window {
    ethereum?: EthereumProviderWithEvents;
  }
}

function readStoredAddress(): string | null {
  const token = localStorage.getItem("iam_jwt");
  if (!token) return null;

  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (payload.exp && payload.exp * 1000 > Date.now()) {
      return payload.sub ?? null;
    }
    if (localStorage.getItem("iam_refresh_token") && payload.sub) {
      return payload.sub;
    }
    localStorage.removeItem("iam_jwt");
  } catch {
    localStorage.removeItem("iam_jwt");
  }
  return null;
}

/**
 * Wraps wallet-connect (EIP-6963 + window.ethereum) + SIWE login, short-lived JWT +
 * rotating refresh token lifecycle, and automatic sign-out on account or network changes.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(() => readStoredAddress());
  const [isConnecting, setIsConnecting] = useState(false);
  const [chainId, setChainId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [discoveredWallets, setDiscoveredWallets] = useState<DiscoveredWallet[]>([]);
  const [activeRoleOverride, setActiveRoleOverride] = useState<Role | null>(null);

  const isWrongNetwork = chainId !== null && chainId !== EXPECTED_CHAIN_ID;

  useEffect(() => {
    return subscribeEip6963Wallets(setDiscoveredWallets);
  }, []);

  const signOut = useCallback(() => {
    const token = localStorage.getItem("iam_jwt");
    const refreshToken = localStorage.getItem("iam_refresh_token");

    localStorage.removeItem("iam_jwt");
    localStorage.removeItem("iam_refresh_token");
    setAddress(null);
    setActiveRoleOverride(null);
    queryClient.clear();

    if (token || refreshToken) {
      api
        .post(
          "/api/auth/logout",
          refreshToken ? { refreshToken } : {},
          token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
        )
        .catch(() => {
          // Best-effort server revocation on sign-out
        });
    }
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      setAddress(null);
      setActiveRoleOverride(null);
      queryClient.clear();
    };
    window.addEventListener("trustchain:auth-expired", handleExpired);
    return () => window.removeEventListener("trustchain:auth-expired", handleExpired);
  }, []);

  useEffect(() => {
    const ethereum = (getPreferredEthereumProvider(discoveredWallets) ?? window.ethereum) as
      | EthereumProviderWithEvents
      | undefined;
    if (!ethereum) return;

    let mounted = true;
    ethereum
      .request({ method: "eth_chainId" })
      .then((hex) => {
        if (mounted && typeof hex === "string") {
          setChainId(parseInt(hex, 16));
        }
      })
      .catch(() => {
        // Ignore initial chain probe failures when wallet is locked
      });

    const handleAccountsChanged = (accountsArg: unknown) => {
      const accounts = Array.isArray(accountsArg) ? (accountsArg as string[]) : [];
      if (!address) return;
      if (accounts.length === 0) {
        signOut();
        return;
      }
      try {
        if (getAddress(accounts[0]).toLowerCase() !== address.toLowerCase()) {
          signOut();
        }
      } catch {
        signOut();
      }
    };

    const handleChainChanged = (hexArg: unknown) => {
      if (typeof hexArg === "string") {
        setChainId(parseInt(hexArg, 16));
      }
      if (address) {
        signOut();
      }
    };

    ethereum.on?.("accountsChanged", handleAccountsChanged);
    ethereum.on?.("chainChanged", handleChainChanged);

    return () => {
      mounted = false;
      ethereum.removeListener?.("accountsChanged", handleAccountsChanged);
      ethereum.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [address, signOut, discoveredWallets]);

  const switchNetwork = useCallback(async () => {
    setError(null);
    const ethereum = getPreferredEthereumProvider(discoveredWallets) ?? window.ethereum;
    if (!ethereum) {
      setError("No wallet found. Please install MetaMask.");
      return;
    }

    try {
      await ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${EXPECTED_CHAIN_ID.toString(16)}` }],
      });
      setChainId(EXPECTED_CHAIN_ID);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to switch network";
      setError(message);
    }
  }, [discoveredWallets]);

  const connectDemoWallet = useCallback(async (walletAddress?: string) => {
    if (!IS_DEMO_MODE) return;
    setError(null);
    setIsConnecting(true);
    try {
      const target = getAddress(walletAddress ?? Object.keys(MOCK_WALLET_PRESETS)[0]);
      setChainId(EXPECTED_CHAIN_ID);
      setActiveRoleOverride(null);
      const { data: nonceData } = await api.get("/api/auth/nonce", { params: { address: target } });
      const { data: verifyData } = await api.post("/api/auth/verify", {
        message: `${window.location.host} wants you to sign in with your Ethereum account:\n${target}\n\nNonce: ${nonceData.nonce}`,
        signature: "0xdemosignature",
      });
      localStorage.setItem("iam_jwt", verifyData.token);
      if (verifyData.refreshToken) {
        localStorage.setItem("iam_refresh_token", verifyData.refreshToken);
      }
      setAddress(verifyData.address);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to sign in to demo wallet";
      setError(message);
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const connectWithProvider = useCallback(
    async (ethereumProvider?: Eip1193Provider) => {
      setError(null);
      const ethereum = ethereumProvider ?? getPreferredEthereumProvider(discoveredWallets) ?? window.ethereum;

      if (!ethereum) {
        if (IS_DEMO_MODE) {
          await connectDemoWallet();
          return;
        }
        setError("No wallet found. Please install MetaMask.");
        return;
      }

      setIsConnecting(true);

      try {
        const provider = new BrowserProvider(ethereum);
        const accounts = await provider.send("eth_requestAccounts", []);
        const walletAddress = getAddress(accounts[0]);

        const network = await provider.getNetwork();
        const currentChainId = Number(network.chainId);
        setChainId(currentChainId);

        if (currentChainId !== EXPECTED_CHAIN_ID) {
          setError(
            `Wrong network (Chain ID ${currentChainId}). Please switch MetaMask to Chain ID ${EXPECTED_CHAIN_ID}.`
          );
          return;
        }

        const signer = await provider.getSigner();

        const { data: nonceData } = await api.get("/api/auth/nonce", {
          params: { address: walletAddress },
        });

        const siweMessage = new SiweMessage({
          domain: window.location.host,
          address: walletAddress,
          statement: "Sign in to TrustChain",
          uri: window.location.origin,
          version: "1",
          chainId: EXPECTED_CHAIN_ID,
          nonce: nonceData.nonce,
        });
        const messageToSign = siweMessage.prepareMessage();

        const signature = await signer.signMessage(messageToSign);

        const { data: verifyData } = await api.post("/api/auth/verify", {
          message: messageToSign,
          signature,
        });

        localStorage.setItem("iam_jwt", verifyData.token);
        if (verifyData.refreshToken) {
          localStorage.setItem("iam_refresh_token", verifyData.refreshToken);
        }
        setActiveRoleOverride(null);
        setAddress(verifyData.address);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to sign in";
        setError(message);
      } finally {
        setIsConnecting(false);
      }
    },
    [connectDemoWallet, discoveredWallets]
  );

  const connectAndSignIn = useCallback(async () => {
    await connectWithProvider();
  }, [connectWithProvider]);

  const value: AuthContextValue = {
    address,
    isAuthenticated: !!address,
    isConnecting,
    chainId: chainId ?? (IS_DEMO_MODE && address ? EXPECTED_CHAIN_ID : null),
    isWrongNetwork,
    error,
    discoveredWallets,
    activeRoleOverride,
    isMockMode: IS_DEMO_MODE,
    connectAndSignIn,
    connectWithProvider,
    connectDemoWallet,
    switchNetwork,
    setActiveRoleOverride,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
