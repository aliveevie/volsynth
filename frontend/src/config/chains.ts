export const HEDERA_TESTNET = {
  chainId: "0x128",
  chainIdDecimal: 296,
  chainName: "Hedera Testnet",
  rpcUrls: ["https://testnet.hashio.io/api"],
  blockExplorerUrls: ["https://hashscan.io/testnet/"],
  nativeCurrency: {
    name: "HBAR",
    symbol: "HBAR",
    decimals: 18,
  },
};

export async function addHederaTestnet(ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> }): Promise<void> {
  const provider = ethereum || window.ethereum;
  if (!provider) {
    throw new Error("MetaMask is not installed");
  }

  await provider.request({
    method: "wallet_addEthereumChain",
    params: [
      {
        chainId: HEDERA_TESTNET.chainId,
        chainName: HEDERA_TESTNET.chainName,
        rpcUrls: HEDERA_TESTNET.rpcUrls,
        blockExplorerUrls: HEDERA_TESTNET.blockExplorerUrls,
        nativeCurrency: HEDERA_TESTNET.nativeCurrency,
      },
    ],
  });
}

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
    };
  }
}
