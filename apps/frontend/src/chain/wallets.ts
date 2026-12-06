import type { Eip1193Provider } from "ethers";

export interface DiscoveredWallet {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
  provider: Eip1193Provider;
}

interface Eip6963AnnounceEvent extends Event {
  detail: {
    info: {
      uuid: string;
      name: string;
      icon: string;
      rdns: string;
    };
    provider: Eip1193Provider;
  };
}

/**
 * Discovers injected EVM wallets via EIP-6963 while falling back to
 * window.ethereum for older extensions and mobile in-app browsers.
 */
export function subscribeEip6963Wallets(onChange: (wallets: DiscoveredWallet[]) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const map = new Map<string, DiscoveredWallet>();

  const handleAnnounce = (event: Event) => {
    const detail = (event as Eip6963AnnounceEvent).detail;
    if (!detail?.info?.uuid || !detail.provider) return;
    map.set(detail.info.uuid, {
      uuid: detail.info.uuid,
      name: detail.info.name,
      icon: detail.info.icon,
      rdns: detail.info.rdns,
      provider: detail.provider,
    });
    onChange(Array.from(map.values()));
  };

  window.addEventListener("eip6963:announceProvider", handleAnnounce);
  window.dispatchEvent(new Event("eip6963:requestProvider"));

  return () => {
    window.removeEventListener("eip6963:announceProvider", handleAnnounce);
  };
}

export function getPreferredEthereumProvider(discovered: DiscoveredWallet[]): Eip1193Provider | undefined {
  const metamask = discovered.find((w) => w.rdns.includes("metamask") || /metamask/i.test(w.name));
  if (metamask) return metamask.provider;
  if (discovered[0]) return discovered[0].provider;
  return typeof window !== "undefined" ? window.ethereum : undefined;
}
