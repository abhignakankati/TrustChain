import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react";
import { BrowserProvider, getAddress, type Eip1193Provider } from "ethers";
import { SiweMessage } from "siwe";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { EXPECTED_CHAIN_ID } from "@/lib/contracts";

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
}

interface AuthContextValue extends AuthState {
  connectAndSignIn: () => Promise<void>;
  switchNetwork: () => Promise<void>;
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
 * Wraps wallet-connect + SIWE login, short-lived JWT + rotating refresh token
 * lifecycle, and automatic sign-out on MetaMask account or network changes.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(() => readStoredAddress());
  const [isConnecting, setIsConnecting] = useState(false);
  const [chainId, setChainId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isWrongNetwork = chainId !== null && chainId !== EXPECTED_CHAIN_ID;

  const signOut = useCallback(() => {
    const token = localStorage.getItem("iam_jwt");
    const refreshToken = localStorage.getItem("iam_refresh_token");

    localStorage.removeItem("iam_jwt");
    localStorage.removeItem("iam_refresh_token");
    setAddress(null);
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

  // Listen for forced sign-out when token refresh fails
  useEffect(() => {
    const handleExpired = () => {
      setAddress(null);
      queryClient.clear();
    };
    window.addEventListener("trustchain:auth-expired", handleExpired);
    return () => window.removeEventListener("trustchain:auth-expired", handleExpired);
  }, []);

  // Track MetaMask chainId and react to accountsChanged / chainChanged events
  useEffect(() => {
    const ethereum = window.ethereum;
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
  }, [address, signOut]);

  const switchNetwork = useCallback(async () => {
    setError(null);
    if (!window.ethereum) {
      setError("No wallet found. Please install MetaMask.");
      return;
    }

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${EXPECTED_CHAIN_ID.toString(16)}` }],
      });
      setChainId(EXPECTED_CHAIN_ID);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to switch network";
      setError(message);
    }
  }, []);

  const connectAndSignIn = useCallback(async () => {
    setError(null);

    if (!window.ethereum) {
      setError("No wallet found. Please install MetaMask.");
      return;
    }

    setIsConnecting(true);

    try {
      const provider = new BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      const walletAddress = getAddress(accounts[0]);

      const network = await provider.getNetwork();
      const currentChainId = Number(network.chainId);
      setChainId(currentChainId);

      if (currentChainId !== EXPECTED_CHAIN_ID) {
        setError(`Wrong network (Chain ID ${currentChainId}). Please switch MetaMask to Chain ID ${EXPECTED_CHAIN_ID}.`);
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
      setAddress(verifyData.address);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to sign in";
      setError(message);
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const value: AuthContextValue = {
    address,
    isAuthenticated: !!address,
    isConnecting,
    chainId,
    isWrongNetwork,
    error,
    connectAndSignIn,
    switchNetwork,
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
