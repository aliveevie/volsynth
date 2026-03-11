import React from "react";
import { ethers } from "ethers";

interface PositionPanelProps {
  isConnected: boolean;
  position: {
    collateralAmount: bigint;
    synthMinted: bigint;
  };
  collateralRatio: number;
  goldPrice: number | null;
  hbarPrice: number | null;
  loading: boolean;
}

const PositionPanel: React.FC<PositionPanelProps> = ({
  isConnected,
  position,
  collateralRatio,
  goldPrice,
  hbarPrice,
  loading,
}) => {
  const hasPosition = position.synthMinted > 0n;

  const collateralHbar = parseFloat(
    ethers.formatEther(position.collateralAmount)
  );
  // sGOLD has 8 decimals
  const synthMinted = parseFloat(ethers.formatUnits(position.synthMinted, 8));

  const calculateHealthFactor = (): number => {
    if (!goldPrice || !hbarPrice || synthMinted <= 0 || collateralHbar <= 0)
      return 0;
    // collateralRatio is in basis points: 13000 = 130%
    const crDecimal = collateralRatio / 10000;
    const requiredCollateralValue = synthMinted * goldPrice * crDecimal;
    const actualCollateralValue = collateralHbar * hbarPrice;
    return actualCollateralValue / requiredCollateralValue;
  };

  const healthFactor = calculateHealthFactor();

  const getHealthColor = (hf: number): string => {
    if (hf >= 1.2) return "bg-cr-low";
    if (hf >= 1.0) return "bg-cr-med";
    return "bg-cr-high";
  };

  const getHealthTextColor = (hf: number): string => {
    if (hf >= 1.2) return "text-cr-low";
    if (hf >= 1.0) return "text-cr-med";
    return "text-cr-high";
  };

  const getHealthLabel = (hf: number): string => {
    if (hf >= 1.5) return "Healthy";
    if (hf >= 1.2) return "Safe";
    if (hf >= 1.0) return "At Risk";
    return "Liquidatable";
  };

  const healthPercent = Math.min(healthFactor * 50, 100);

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-slate-300 mb-4">
        Your Position
      </h3>

      {!isConnected ? (
        <p className="text-sm text-slate-500 text-center py-6">
          Connect your wallet to view your position
        </p>
      ) : loading ? (
        <div className="flex items-center justify-center py-6">
          <svg
            className="animate-spin h-5 w-5 text-violet-400"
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
        </div>
      ) : !hasPosition ? (
        <p className="text-sm text-slate-500 text-center py-6">
          No active position
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <span className="text-sm text-slate-400">Collateral</span>
            <span className="text-sm text-white font-mono">
              {collateralHbar.toLocaleString(undefined, {
                maximumFractionDigits: 4,
              })}{" "}
              HBAR
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-sm text-slate-400">sGOLD Minted</span>
            <span className="text-sm text-amber-400 font-mono">
              {synthMinted.toLocaleString(undefined, {
                maximumFractionDigits: 6,
              })}{" "}
              sGOLD
            </span>
          </div>

          <div className="border-t border-slate-700 pt-3">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm text-slate-400">Health Factor</span>
              <span
                className={`text-sm font-mono font-bold ${getHealthTextColor(
                  healthFactor
                )}`}
              >
                {healthFactor.toFixed(2)} - {getHealthLabel(healthFactor)}
              </span>
            </div>

            <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${getHealthColor(
                  healthFactor
                )}`}
                style={{ width: `${healthPercent}%` }}
              />
            </div>

            <div className="flex justify-between mt-1">
              <span className="text-xs text-slate-600">Liquidatable</span>
              <span className="text-xs text-slate-600">Healthy</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PositionPanel;
