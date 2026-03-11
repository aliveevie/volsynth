import React, { useState } from "react";

interface UpdateOracleButtonProps {
  isConnected: boolean;
  fetchPriceUpdateData: () => Promise<{
    priceUpdateData: string[];
    goldPrice: number | null;
    hbarPrice: number | null;
  }>;
  updateVolatility: (priceUpdateData: string[]) => Promise<void>;
}

const UpdateOracleButton: React.FC<UpdateOracleButtonProps> = ({
  isConnected,
  fetchPriceUpdateData,
  updateVolatility,
}) => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleUpdate = async () => {
    setLoading(true);
    setMessage(null);

    try {
      const { priceUpdateData } = await fetchPriceUpdateData();

      if (priceUpdateData.length === 0) {
        throw new Error("Failed to fetch price data from Pyth");
      }

      await updateVolatility(priceUpdateData);
      setMessage({
        type: "success",
        text: "Oracle updated successfully!",
      });

      setTimeout(() => setMessage(null), 5000);
    } catch (error: unknown) {
      const err = error as Error;
      setMessage({
        type: "error",
        text: err.message || "Failed to update oracle",
      });

      setTimeout(() => setMessage(null), 8000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-slate-300 mb-2">
        Update Oracle
      </h3>
      <p className="text-xs text-slate-500 mb-4">
        Push a new price observation from Pyth to the on-chain volatility oracle.
        Anyone can call this to keep the oracle updated.
      </p>

      {isConnected ? (
        <button
          onClick={handleUpdate}
          disabled={loading}
          className="w-full py-3 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <span className="flex items-center justify-center space-x-2">
              <svg
                className="animate-spin h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              <span>Updating Oracle...</span>
            </span>
          ) : (
            "Push Price Update"
          )}
        </button>
      ) : (
        <p className="text-sm text-slate-500 text-center py-2">
          Connect wallet to update oracle
        </p>
      )}

      {message && (
        <div
          className={`mt-3 px-4 py-2.5 rounded-lg text-sm ${
            message.type === "success"
              ? "bg-cr-low/10 border border-cr-low/30 text-cr-low"
              : "bg-cr-high/10 border border-cr-high/30 text-cr-high"
          }`}
        >
          {message.text}
        </div>
      )}
    </div>
  );
};

export default UpdateOracleButton;
