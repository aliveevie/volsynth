import React from "react";
import { HEDERA_TESTNET } from "../config/chains";

interface HeaderProps {
  account: string | null;
  chainId: number | null;
  isConnected: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
}

const Header: React.FC<HeaderProps> = ({
  account,
  chainId,
  isConnected,
  connect,
  disconnect,
}) => {
  const isCorrectChain = chainId === HEDERA_TESTNET.chainIdDecimal;

  const truncatedAddress = account
    ? `${account.slice(0, 6)}...${account.slice(-4)}`
    : "";

  return (
    <header className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-700">
      <div className="flex items-center space-x-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
          <span className="text-white font-bold text-sm">VS</span>
        </div>
        <h1 className="text-xl font-bold text-white tracking-tight">
          VolSynth
        </h1>
      </div>

      <div className="flex items-center space-x-4">
        {isConnected && (
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-600">
            <div
              className={`w-2 h-2 rounded-full ${
                isCorrectChain ? "bg-cr-low" : "bg-cr-high"
              }`}
            />
            <span className="text-sm text-slate-300">
              {isCorrectChain ? "Hedera Testnet" : "Wrong Network"}
            </span>
          </div>
        )}

        {isConnected ? (
          <div className="flex items-center space-x-2">
            <span className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-sm text-slate-300 font-mono">
              {truncatedAddress}
            </span>
            <button
              onClick={disconnect}
              className="px-4 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm text-slate-300 transition-colors"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <button
            onClick={connect}
            className="px-5 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-medium text-sm transition-all"
          >
            Connect Wallet
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
