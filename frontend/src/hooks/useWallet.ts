import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import { HEDERA_TESTNET, addHederaTestnet } from "../config/chains";

interface UseWalletReturn {
  account: string | null;
  chainId: number | null;
  isConnected: boolean;
  provider: ethers.BrowserProvider | null;
  signer: ethers.Signer | null;
  connect: () => Promise<void>;
  disconnect: () => void;
}

// When multiple wallet extensions are installed (MetaMask + Coinbase etc.),
// window.ethereum may be a proxy that doesn't work properly.
// This function finds the correct MetaMask provider.
function getEthereumProvider(): ethers.Eip1193Provider | null {
  const eth = window.ethereum;
  if (!eth) return null;

  // If multiple providers exist, find MetaMask specifically
  const providers = (eth as unknown as { providers?: ethers.Eip1193Provider[] }).providers;
  if (Array.isArray(providers) && providers.length > 0) {
    const metaMask = providers.find(
      (p) => (p as unknown as { isMetaMask?: boolean }).isMetaMask
    );
    if (metaMask) return metaMask;
    // Fallback to first provider
    return providers[0];
  }

  // Single provider
  return eth as ethers.Eip1193Provider;
}

export function useWallet(): UseWalletReturn {
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [provider, setProvider] = useState<ethers.BrowserProvider | null>(null);
  const [signer, setSigner] = useState<ethers.Signer | null>(null);

  const isConnected = account !== null;

  const connect = useCallback(async () => {
    const ethereum = getEthereumProvider();

    if (!ethereum) {
      alert("Please install MetaMask to use VolSynth.");
      return;
    }

    try {
      const accounts = (await ethereum.request({
        method: "eth_requestAccounts",
      })) as string[];

      const browserProvider = new ethers.BrowserProvider(ethereum);
      const walletSigner = await browserProvider.getSigner();
      const network = await browserProvider.getNetwork();
      const currentChainId = Number(network.chainId);

      if (currentChainId !== HEDERA_TESTNET.chainIdDecimal) {
        try {
          await ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: HEDERA_TESTNET.chainId }],
          });
        } catch (switchError: unknown) {
          const err = switchError as { code?: number };
          if (err.code === 4902) {
            await addHederaTestnet(ethereum);
          } else {
            throw switchError;
          }
        }

        const updatedProvider = new ethers.BrowserProvider(ethereum);
        const updatedSigner = await updatedProvider.getSigner();
        const updatedNetwork = await updatedProvider.getNetwork();

        setProvider(updatedProvider);
        setSigner(updatedSigner);
        setChainId(Number(updatedNetwork.chainId));
      } else {
        setProvider(browserProvider);
        setSigner(walletSigner);
        setChainId(currentChainId);
      }

      setAccount(accounts[0]);
    } catch (error) {
      console.error("Failed to connect wallet:", error);
      alert("Failed to connect wallet. Please make sure MetaMask is installed and try again.");
    }
  }, []);

  const disconnect = useCallback(() => {
    setAccount(null);
    setChainId(null);
    setProvider(null);
    setSigner(null);
  }, []);

  useEffect(() => {
    const ethereum = getEthereumProvider();
    if (!ethereum) return;

    const emitter = ethereum as unknown as {
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
    };

    const handleAccountsChanged = (...args: unknown[]) => {
      const accounts = args[0] as string[];
      if (accounts.length === 0) {
        disconnect();
      } else {
        setAccount(accounts[0]);
      }
    };

    const handleChainChanged = (...args: unknown[]) => {
      const newChainId = args[0] as string;
      setChainId(parseInt(newChainId, 16));
      if (account) {
        connect();
      }
    };

    emitter.on("accountsChanged", handleAccountsChanged);
    emitter.on("chainChanged", handleChainChanged);

    return () => {
      emitter.removeListener("accountsChanged", handleAccountsChanged);
      emitter.removeListener("chainChanged", handleChainChanged);
    };
  }, [account, connect, disconnect]);

  return { account, chainId, isConnected, provider, signer, connect, disconnect };
}
