import { useState, useEffect, useCallback } from "react";
import { ethers } from "ethers";
import {
  VOLATILITY_ORACLE_ADDRESS,
  VOLATILITY_ORACLE_ABI,
} from "../config/contracts";

const PUBLIC_RPC = "https://testnet.hashio.io/api";

interface UseVolatilityOracleReturn {
  collateralRatio: number;
  volatility: number;
  latestPrice: number;
  loading: boolean;
  updateVolatility: (priceUpdateData: string[]) => Promise<void>;
  fetchData: () => Promise<void>;
}

export function useVolatilityOracle(
  provider: ethers.BrowserProvider | null,
  signer: ethers.Signer | null
): UseVolatilityOracleReturn {
  const [collateralRatio, setCollateralRatio] = useState<number>(15000);
  const [volatility, setVolatility] = useState<number>(0);
  const [latestPrice, setLatestPrice] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchData = useCallback(async () => {
    // Use wallet provider if available, otherwise fall back to public RPC
    const readProvider = provider || new ethers.JsonRpcProvider(PUBLIC_RPC);

    try {
      setLoading(true);
      const contract = new ethers.Contract(
        VOLATILITY_ORACLE_ADDRESS,
        VOLATILITY_ORACLE_ABI,
        readProvider
      );

      const [cr, vol] = await Promise.all([
        contract.currentCollateralRatio(),
        contract.currentVolatility(),
      ]);

      setCollateralRatio(Number(cr));
      setVolatility(Number(vol));

      try {
        const price = await contract.getLatestPrice();
        setLatestPrice(Number(price));
      } catch {
        // No price data yet — that's ok
      }
    } catch (error) {
      console.error("Failed to fetch oracle data:", error);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  const updateVolatility = useCallback(
    async (priceUpdateData: string[]) => {
      if (!signer) {
        throw new Error("Wallet not connected");
      }

      const contract = new ethers.Contract(
        VOLATILITY_ORACLE_ADDRESS,
        VOLATILITY_ORACLE_ABI,
        signer
      );

      const tx = await contract.updateVolatility(priceUpdateData, {
        value: ethers.parseEther("0.02"),
        gasLimit: 2_000_000,
      });
      await tx.wait();
      await fetchData();
    },
    [signer, fetchData]
  );

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15000);
    return () => clearInterval(interval);
  }, [fetchData]);

  return { collateralRatio, volatility, latestPrice, loading, updateVolatility, fetchData };
}
