import React, { useEffect } from "react";
import Header from "./components/Header";
import Dashboard from "./components/Dashboard";
import MintBurnPanel from "./components/MintBurnPanel";
import PositionPanel from "./components/PositionPanel";
import UpdateOracleButton from "./components/UpdateOracleButton";
import HCSAuditFeed from "./components/HCSAuditFeed";
import { useWallet } from "./hooks/useWallet";
import { useVolatilityOracle } from "./hooks/useVolatilityOracle";
import { useSynthVault } from "./hooks/useSynthVault";
import { useHCSFeed } from "./hooks/useHCSFeed";
import { usePythPrice } from "./hooks/usePythPrice";

const App: React.FC = () => {
  const wallet = useWallet();
  const oracle = useVolatilityOracle(wallet.provider, wallet.signer);
  const vault = useSynthVault(wallet.signer, wallet.provider);
  const hcsFeed = useHCSFeed();
  const pyth = usePythPrice();

  // Fetch Pyth prices on mount and periodically
  useEffect(() => {
    pyth.fetchPriceUpdateData();
    const interval = setInterval(() => {
      pyth.fetchPriceUpdateData();
    }, 30000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch user position when wallet connects
  useEffect(() => {
    if (wallet.account) {
      vault.fetchPosition(wallet.account);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet.account]);

  return (
    <div className="min-h-screen bg-[#0f172a]">
      <Header
        account={wallet.account}
        chainId={wallet.chainId}
        isConnected={wallet.isConnected}
        connect={wallet.connect}
        disconnect={wallet.disconnect}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - 2/3 width */}
          <div className="lg:col-span-2 space-y-6">
            <Dashboard
              goldPrice={pyth.goldPrice}
              hbarPrice={pyth.hbarPrice}
              volatility={oracle.volatility}
              collateralRatio={oracle.collateralRatio}
            />
            <MintBurnPanel
              isConnected={wallet.isConnected}
              collateralRatio={oracle.collateralRatio}
              goldPrice={pyth.goldPrice}
              hbarPrice={pyth.hbarPrice}
              fetchPriceUpdateData={pyth.fetchPriceUpdateData}
              depositAndMint={vault.depositAndMint}
              burnAndWithdraw={vault.burnAndWithdraw}
            />
          </div>

          {/* Right Column - 1/3 width */}
          <div className="space-y-6">
            <PositionPanel
              isConnected={wallet.isConnected}
              position={vault.position}
              collateralRatio={oracle.collateralRatio}
              goldPrice={pyth.goldPrice}
              hbarPrice={pyth.hbarPrice}
              loading={vault.loading}
            />
            <UpdateOracleButton
              isConnected={wallet.isConnected}
              fetchPriceUpdateData={pyth.fetchPriceUpdateData}
              updateVolatility={oracle.updateVolatility}
            />
            <HCSAuditFeed
              messages={hcsFeed.messages}
              loading={hcsFeed.loading}
            />
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
