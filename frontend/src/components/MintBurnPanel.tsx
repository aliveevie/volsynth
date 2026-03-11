import React, { useState } from "react";
import { ethers } from "ethers";

interface MintBurnPanelProps {
  isConnected: boolean;
  collateralRatio: number;
  goldPrice: number | null;
  hbarPrice: number | null;
  fetchPriceUpdateData: () => Promise<{
    priceUpdateData: string[];
    goldPrice: number | null;
    hbarPrice: number | null;
  }>;
  depositAndMint: (
    synthAmount: bigint,
    priceUpdateData: string[],
    value: bigint
  ) => Promise<void>;
  burnAndWithdraw: (
    synthAmount: bigint,
    priceUpdateData: string[],
    value: bigint
  ) => Promise<void>;
}

const MintBurnPanel: React.FC<MintBurnPanelProps> = ({
  isConnected,
  collateralRatio,
  goldPrice,
  hbarPrice,
  fetchPriceUpdateData,
  depositAndMint,
  burnAndWithdraw,
}) => {
  const [activeTab, setActiveTab] = useState<"mint" | "burn">("mint");
  const [amount, setAmount] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const amountNum = parseFloat(amount) || 0;

  // collateralRatio is in basis points: 13000 = 130%
  const crPercent = collateralRatio / 100;

  const calculateRequiredHbar = (): number => {
    if (!goldPrice || !hbarPrice || amountNum <= 0) return 0;
    const goldValue = amountNum * goldPrice;
    const collateralValue = goldValue * (crPercent / 100);
    return collateralValue / hbarPrice;
  };

  const calculateReturnHbar = (): number => {
    if (!goldPrice || !hbarPrice || amountNum <= 0) return 0;
    const goldValue = amountNum * goldPrice;
    return goldValue / hbarPrice;
  };

  const requiredHbar = calculateRequiredHbar();
  const returnHbar = calculateReturnHbar();

  const handleMint = async () => {
    if (!isConnected || amountNum <= 0) return;

    setLoading(true);
    setMessage(null);

    try {
      const { priceUpdateData } = await fetchPriceUpdateData();
      // sGOLD has 8 decimals on HTS
      const synthAmount = ethers.parseUnits(amount, 8);
      // Add 10% buffer to required collateral for price movement
      const collateralWei = ethers.parseEther((requiredHbar * 1.1).toFixed(8));
      const pythFee = ethers.parseEther("0.02");
      const totalValue = collateralWei + pythFee;

      await depositAndMint(synthAmount, priceUpdateData, totalValue);
      setMessage({ type: "success", text: "Successfully minted sGOLD!" });
      setAmount("");
    } catch (error: unknown) {
      const err = error as Error;
      setMessage({
        type: "error",
        text: err.message || "Transaction failed",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleBurn = async () => {
    if (!isConnected || amountNum <= 0) return;

    setLoading(true);
    setMessage(null);

    try {
      const { priceUpdateData } = await fetchPriceUpdateData();
      // sGOLD has 8 decimals on HTS
      const synthAmount = ethers.parseUnits(amount, 8);
      const pythFee = ethers.parseEther("0.02");

      await burnAndWithdraw(synthAmount, priceUpdateData, pythFee);
      setMessage({
        type: "success",
        text: "Successfully burned sGOLD and withdrew HBAR!",
      });
      setAmount("");
    } catch (error: unknown) {
      const err = error as Error;
      setMessage({
        type: "error",
        text: err.message || "Transaction failed",
      });
    } finally {
      setLoading(false);
    }
  };

  function getCRColor(cr: number): string {
    if (cr <= 13000) return "text-cr-low";
    if (cr <= 15000) return "text-cr-med";
    return "text-cr-high";
  }

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
      {/* Tabs */}
      <div className="flex border-b border-slate-700">
        <button
          onClick={() => {
            setActiveTab("mint");
            setAmount("");
            setMessage(null);
          }}
          className={`flex-1 py-3 text-sm font-medium transition-colors ${
            activeTab === "mint"
              ? "bg-slate-700/50 text-violet-400 border-b-2 border-violet-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Mint sGOLD
        </button>
        <button
          onClick={() => {
            setActiveTab("burn");
            setAmount("");
            setMessage(null);
          }}
          className={`flex-1 py-3 text-sm font-medium transition-colors ${
            activeTab === "burn"
              ? "bg-slate-700/50 text-amber-400 border-b-2 border-amber-400"
              : "text-slate-400 hover:text-slate-300"
          }`}
        >
          Burn sGOLD
        </button>
      </div>

      <div className="p-5 space-y-4">
        {/* Amount Input */}
        <div>
          <label className="block text-xs text-slate-400 mb-1.5">
            sGOLD Amount
          </label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.0"
            min="0"
            step="0.001"
            className="w-full px-4 py-3 bg-slate-900 border border-slate-600 rounded-lg text-white text-lg font-mono focus:outline-none focus:border-violet-500 transition-colors"
          />
        </div>

        {/* Calculation Display */}
        {amountNum > 0 && (
          <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-3 space-y-2">
            {activeTab === "mint" ? (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Required Collateral</span>
                  <span className="text-white font-mono">
                    {requiredHbar.toLocaleString(undefined, {
                      maximumFractionDigits: 4,
                    })}{" "}
                    HBAR
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Collateral Ratio</span>
                  <span className={`font-mono ${getCRColor(collateralRatio)}`}>
                    {crPercent}%
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Pyth Update Fee</span>
                  <span className="text-white font-mono">0.01 HBAR</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">HBAR to Receive</span>
                  <span className="text-white font-mono">
                    ~{" "}
                    {returnHbar.toLocaleString(undefined, {
                      maximumFractionDigits: 4,
                    })}{" "}
                    HBAR
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Pyth Update Fee</span>
                  <span className="text-white font-mono">0.01 HBAR</span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Action Button */}
        {isConnected ? (
          <button
            onClick={activeTab === "mint" ? handleMint : handleBurn}
            disabled={loading || amountNum <= 0}
            className={`w-full py-3 rounded-lg font-medium text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              activeTab === "mint"
                ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white"
                : "bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white"
            }`}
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
                <span>Processing...</span>
              </span>
            ) : activeTab === "mint" ? (
              "Mint sGOLD"
            ) : (
              "Burn sGOLD"
            )}
          </button>
        ) : (
          <p className="text-center text-sm text-slate-500 py-3">
            Connect your wallet to {activeTab === "mint" ? "mint" : "burn"}{" "}
            sGOLD
          </p>
        )}

        {/* Message */}
        {message && (
          <div
            className={`px-4 py-2.5 rounded-lg text-sm ${
              message.type === "success"
                ? "bg-cr-low/10 border border-cr-low/30 text-cr-low"
                : "bg-cr-high/10 border border-cr-high/30 text-cr-high"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* Token Association Note */}
        <p className="text-xs text-slate-500 text-center">
          Note: You may need to associate with the sGOLD token on Hedera before
          receiving tokens. Use the SynthMinter contract's associateWithToken
          function.
        </p>
      </div>
    </div>
  );
};

export default MintBurnPanel;
