import { useState, useCallback } from "react";

const GOLD_PRICE_ID =
  "0x765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2";
const HBAR_PRICE_ID =
  "0x3728e591097635310e6341af53db8b7ee42da9b3a8d918f9463ce9cca886dfbd";

interface UsePythPriceReturn {
  goldPrice: number | null;
  hbarPrice: number | null;
  fetchPriceUpdateData: () => Promise<{
    priceUpdateData: string[];
    goldPrice: number | null;
    hbarPrice: number | null;
  }>;
  loading: boolean;
}

export function usePythPrice(): UsePythPriceReturn {
  const [goldPrice, setGoldPrice] = useState<number | null>(null);
  const [hbarPrice, setHbarPrice] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const fetchPriceUpdateData = useCallback(async () => {
    setLoading(true);
    try {
      const goldId = GOLD_PRICE_ID.replace("0x", "");
      const hbarId = HBAR_PRICE_ID.replace("0x", "");

      const response = await fetch(
        `https://hermes.pyth.network/v2/updates/price/latest?ids[]=${goldId}&ids[]=${hbarId}`
      );

      if (!response.ok) {
        throw new Error(`Pyth Hermes responded with ${response.status}`);
      }

      const data = await response.json();

      let fetchedGoldPrice: number | null = null;
      let fetchedHbarPrice: number | null = null;

      if (data.parsed && Array.isArray(data.parsed)) {
        for (const item of data.parsed) {
          const id = item.id;
          const price = Number(item.price.price) * Math.pow(10, Number(item.price.expo));

          if (id === goldId) {
            fetchedGoldPrice = price;
          } else if (id === hbarId) {
            fetchedHbarPrice = price;
          }
        }
      }

      setGoldPrice(fetchedGoldPrice);
      setHbarPrice(fetchedHbarPrice);

      const priceUpdateData: string[] = data.binary?.data || [];

      return {
        priceUpdateData: priceUpdateData.map((d: string) => "0x" + d),
        goldPrice: fetchedGoldPrice,
        hbarPrice: fetchedHbarPrice,
      };
    } catch (error) {
      console.error("Failed to fetch Pyth price data:", error);
      return { priceUpdateData: [], goldPrice: null, hbarPrice: null };
    } finally {
      setLoading(false);
    }
  }, []);

  return { goldPrice, hbarPrice, fetchPriceUpdateData, loading };
}
