# VolSynth Protocol — Full Architecture
### Volatility-Adaptive Synthetic Asset Protocol on Hedera
**Hackathon:** Hedera Hello Future Apex 2026 | **Track:** DeFi & Tokenization

---

## 1. Project Summary

VolSynth is the first synthetic asset protocol on Hedera. Users deposit HBAR or HTS tokens as collateral to mint synthetic assets (sGOLD, sBTC, sETH). What makes it novel: collateral ratios are **not static**. A real-time volatility engine — built directly on top of Pyth oracle price feeds — automatically tightens or relaxes collateral requirements based on live market volatility. Every ratio change is logged immutably on HCS (Hedera Consensus Service), giving VolSynth a transparency and auditability layer that no synthetic protocol on any other chain has natively.

**One-liner for judges:** *"The only chain with sub-second finality and sub-cent fees where dynamic collateral ratios can actually outpace market volatility — and prove it on-chain."*

---

## 2. System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + WalletConnect)              │
│   Dashboard │ Mint/Burn UI │ Collateral Manager │ HCS Audit Feed     │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ ethers.js / Hedera SDK
┌──────────────────────────▼──────────────────────────────────────────┐
│                     HEDERA EVM LAYER (Chain ID 295/296)              │
│                                                                      │
│  ┌─────────────────┐  ┌──────────────────┐  ┌────────────────────┐  │
│  │  VolatilityOracle│  │  SynthVault       │  │  SynthMinter       │  │
│  │  (Core Engine)   │  │  (Collateral Mgr) │  │  (HTS Token Mgr)   │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬───────────┘  │
│           │                     │                      │              │
│  ┌────────▼─────────────────────▼──────────────────────▼───────────┐ │
│  │                    HCS Audit Logger                               │ │
│  │         (Immutable on-chain log of every CR change)               │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
          │                          │
┌─────────▼──────────┐    ┌──────────▼─────────────────────────────┐
│  PYTH ORACLE NETWORK│    │     HTS (Hedera Token Service)          │
│  Pull-model price   │    │  sGOLD | sBTC | sETH tokens minted here │
│  feeds for sAssets  │    └─────────────────────────────────────────┘
└────────────────────┘
```

---

## 3. Smart Contract Architecture

### 3.1 VolatilityOracle.sol — The Core Engine

This is the heart of the project and directly ports your VolSwap logic.

**Responsibilities:**
- Pulls price feeds from Pyth Network (400+ feeds available on Hedera)
- Computes realized volatility using a rolling window of price observations (e.g. 20 samples)
- Classifies market regime into three tiers: LOW / MEDIUM / HIGH volatility
- Outputs a `targetCollateralRatio` that other contracts consume
- Emits every ratio change as an HCS topic message

**Key state variables:**
```solidity
// Pyth contract address on Hedera
IPyth public pyth;

// Price observation ring buffer
int64[] public priceHistory;
uint256 public observationWindow = 20;

// Collateral ratio tiers (in basis points, 15000 = 150%)
uint256 public constant CR_LOW_VOL    = 13000; // 130%
uint256 public constant CR_MED_VOL    = 15000; // 150%
uint256 public constant CR_HIGH_VOL   = 20000; // 200%

// Current active CR
uint256 public currentCollateralRatio;

// HCS topic for audit logging
bytes32 public hcsTopicId;
```

**Core function — `updateVolatility()`:**
```solidity
function updateVolatility(
    bytes[] calldata priceUpdateData,
    bytes32 priceId
) external payable {
    // 1. Pay Pyth update fee and pull fresh price
    uint fee = pyth.getUpdateFee(priceUpdateData);
    pyth.updatePriceFeeds{value: fee}(priceUpdateData);
    PythStructs.Price memory price = pyth.getPrice(priceId);

    // 2. Push to ring buffer
    _pushObservation(price.price);

    // 3. Compute realized volatility (std dev of log returns)
    uint256 vol = _computeVolatility();

    // 4. Determine new CR tier
    uint256 newCR = _classifyVolatility(vol);

    // 5. If CR changed, update state and log to HCS
    if (newCR != currentCollateralRatio) {
        uint256 oldCR = currentCollateralRatio;
        currentCollateralRatio = newCR;
        emit CollateralRatioUpdated(oldCR, newCR, vol, block.timestamp);
        _logToHCS(oldCR, newCR, vol); // HCS write
    }
}
```

**Volatility computation:**
```solidity
function _computeVolatility() internal view returns (uint256) {
    // Compute log returns across observation window
    // Return annualized std dev in basis points
    // (Same logic as VolSwap's fee calculator, adapted for CR output)
}

function _classifyVolatility(uint256 vol) internal pure returns (uint256) {
    if (vol < 500)  return CR_LOW_VOL;   // <5% annualized vol
    if (vol < 1500) return CR_MED_VOL;   // 5-15% vol
    return CR_HIGH_VOL;                  // >15% vol
}
```

---

### 3.2 SynthVault.sol — Collateral Manager

**Responsibilities:**
- Accepts HBAR or whitelisted HTS tokens as collateral
- Locks collateral and mints/burns synthetic tokens via SynthMinter
- Reads `currentCollateralRatio` from VolatilityOracle on every mint
- Liquidates undercollateralized positions when CR threshold is breached
- ERC4626-compatible (leverage Hedera's accelerator vault code directly)

**Key functions:**
```solidity
// Deposit collateral and mint synthetics
function depositAndMint(
    address collateralToken,
    uint256 collateralAmount,
    address syntheticAsset,
    uint256 synthAmount
) external;

// Burn synthetics and withdraw collateral
function burnAndWithdraw(
    address syntheticAsset,
    uint256 synthAmount
) external;

// Check if position is undercollateralized
function isLiquidatable(address user) external view returns (bool);

// Liquidate an underwater position
function liquidate(address user, address syntheticAsset) external;

// Get required collateral for a given synth amount
function requiredCollateral(
    uint256 synthAmount,
    address syntheticAsset
) external view returns (uint256) {
    uint256 cr = volatilityOracle.currentCollateralRatio();
    uint256 synthPrice = _getSynthPrice(syntheticAsset); // from Pyth
    return (synthAmount * synthPrice * cr) / (PRECISION * 10000);
}
```

---

### 3.3 SynthMinter.sol — HTS Token Manager

**Responsibilities:**
- Creates and manages synthetic asset HTS tokens (sGOLD, sBTC, sETH)
- Mints/burns tokens on SynthVault instruction only
- Each synthetic is a native HTS fungible token (not an ERC20 wrapper)
- Leverages HTS precompile for gas-efficient token operations

**Key functions:**
```solidity
// Deploy a new synthetic HTS token
function createSyntheticAsset(
    string memory name,
    string memory symbol,
    bytes32 pythPriceId
) external returns (address tokenAddress);

// Mint synthetic tokens (only callable by SynthVault)
function mint(address to, address syntheticToken, uint256 amount) external;

// Burn synthetic tokens (only callable by SynthVault)
function burn(address from, address syntheticToken, uint256 amount) external;
```

**HTS precompile usage:**
```solidity
// Using Hedera's IHederaTokenService precompile at 0x167
IHederaTokenService constant HTS = IHederaTokenService(0x0000000000000000000000000000000000000167);

function _mintHTS(address token, int64 amount) internal {
    (int responseCode, , ) = HTS.mintToken(token, amount, new bytes[](0));
    require(responseCode == HederaResponseCodes.SUCCESS, "HTS mint failed");
}
```

---

### 3.4 HCSAuditLogger.sol — Immutable Audit Trail

This is your killer differentiator vs. every other synth protocol.

**Responsibilities:**
- Writes every collateral ratio change to an HCS topic as a structured JSON message
- Anyone can subscribe to the topic and verify the entire history of protocol decisions
- Messages are finalized in ~3-5 seconds on Hedera mainnet

**HCS message structure:**
```json
{
  "event": "CR_UPDATE",
  "timestamp": 1741500000,
  "old_cr": 15000,
  "new_cr": 20000,
  "volatility_bps": 1823,
  "trigger": "PRICE_FEED_UPDATE",
  "block": 7483920
}
```

**Integration pattern:**
```solidity
// HCS topic submission via Hedera SDK (off-chain relay)
// The contract emits events; a lightweight Node.js relay
// subscribes and writes to HCS using the Hedera JS SDK

// On-chain: emit structured event
event CollateralRatioUpdated(
    uint256 indexed oldCR,
    uint256 indexed newCR,
    uint256 volatilityBps,
    uint256 timestamp
);

// Off-chain relay (Node.js):
// TopicMessageSubmitTransaction()
//   .setTopicId(topicId)
//   .setMessage(JSON.stringify(auditMessage))
//   .execute(client)
```

---

## 4. Hedera Services Integration Map

| Service | How VolSynth Uses It | Why Hedera-Native |
|---|---|---|
| **HTS (Token Service)** | Synthetic assets are native HTS fungible tokens | No ERC20 wrapper overhead; built-in compliance hooks |
| **HCS (Consensus Service)** | Immutable audit log of every CR change | Finalized in ~3s; verifiable by anyone; no other synth does this |
| **Hedera EVM** | All smart contracts deployed here | EVM-compatible; Hardhat/Foundry work out of the box |
| **Pyth Oracle** | Live price feeds for collateral + synth assets | Pull-model; 400+ feeds; Hedera-native integration exists |
| **Supra Oracle** | Redundancy / second price source for vol calc | Push model backup; prevents single oracle manipulation |
| **LayerZero (optional)** | Cross-chain collateral deposits from ETH/Polygon | Bridge collateral in, get synths on Hedera |
| **WalletConnect** | Frontend wallet integration | HashPack, MetaMask, Blade wallet support |

---

## 5. Oracle Volatility Engine — Detailed Design

This is directly adapted from your VolSwap Chainlink integration:

```
Price Feed Update (Pyth pull)
         │
         ▼
Ring Buffer (20 observations)
         │
         ▼
Log Returns: ln(P_t / P_{t-1}) for each pair
         │
         ▼
Variance = avg(returns²) - avg(returns)²
         │
         ▼
Realized Vol (bps) = sqrt(variance) * sqrt(365) * 10000
         │
         ▼
┌─────────────────────────────────┐
│  vol < 500 bps  → CR = 130%    │
│  vol 500-1500   → CR = 150%    │
│  vol > 1500 bps → CR = 200%    │
└─────────────────────────────────┘
         │
         ▼
If CR changed → SynthVault reads new CR
              → HCS audit log written
              → Liquidation checks triggered
```

**Attack vector protections** (from your VolSwap research):
- **Oracle manipulation:** Require price confidence interval within bounds (`price.conf / price.price < 0.02`)
- **Flash loan CR gaming:** CR updates require minimum 3 price observations in last 60 seconds
- **Sandwich on CR change:** CR updates have a 1-block grace period before liquidations can be triggered
- **TWAP fallback:** If Pyth feed goes stale (>60s), revert to Supra push oracle

---

## 6. Tech Stack

### Smart Contracts
- **Solidity 0.8.24** — all contracts
- **Foundry** — testing, mainnet forking, attack vector PoCs
- **Hardhat** — deployment scripts to Hedera testnet/mainnet
- **OpenZeppelin** — access control, reentrancy guards
- **Pyth SDK** — `@pythnetwork/pyth-evm-js` for price update encoding
- **HTS Precompile** — `IHederaTokenService` at `0x167`
- **HCS** — via Hedera JS SDK (off-chain relay for topic messages)

### Frontend
- **React + Vite**
- **ethers.js v6** — EVM contract interaction
- **@hashgraph/sdk** — HCS topic subscription (real-time audit feed)
- **Hedera WalletConnect** — HashPack + MetaMask support
- **Recharts** — volatility chart + CR history visualization

### Infrastructure
- **Hedera Testnet** (Chain ID 296) → development
- **Hedera Mainnet** (Chain ID 295) → production
- **HashScan** — transaction explorer for demo
- **Pyth Hermes endpoint** — `https://hermes.pyth.network` for price update data
- **Netlify / Vercel** — frontend hosting

---

## 7. Repository Structure

```
volsynth-protocol/
├── contracts/
│   ├── core/
│   │   ├── VolatilityOracle.sol      ← Main vol engine
│   │   ├── SynthVault.sol            ← Collateral manager
│   │   └── SynthMinter.sol           ← HTS token manager
│   ├── interfaces/
│   │   ├── IVolatilityOracle.sol
│   │   ├── ISynthVault.sol
│   │   └── IHederaTokenService.sol   ← HTS precompile ABI
│   ├── libraries/
│   │   └── VolatilityMath.sol        ← Std dev, log return calcs
│   └── mocks/
│       └── MockPyth.sol              ← For Foundry fork tests
├── test/
│   ├── unit/
│   │   ├── VolatilityOracle.t.sol
│   │   └── SynthVault.t.sol
│   └── attack/
│       ├── OracleManipulation.t.sol  ← Port from VolSwap
│       ├── FlashLoanCRGaming.t.sol
│       └── LiquidationSandwich.t.sol
├── scripts/
│   ├── deploy.ts                     ← Hardhat deploy to Hedera testnet
│   ├── createHCSTopic.ts             ← HCS topic setup
│   └── hcsRelay.ts                   ← Event → HCS message relay
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Dashboard.tsx
│   │   │   ├── MintPanel.tsx
│   │   │   ├── CollateralManager.tsx
│   │   │   └── HCSAuditFeed.tsx      ← Real-time CR change log
│   │   └── hooks/
│   │       ├── useVolatilityOracle.ts
│   │       └── useHCSSubscription.ts ← Live HCS topic reader
├── foundry.toml
├── hardhat.config.ts
└── README.md
```

---

## 8. Development Phases (5 Weeks → March 23 Deadline)

### Week 1 (Feb 17–23) — Foundation
- [ ] Deploy Hedera testnet account + fund via faucet
- [ ] Set up Foundry + Hardhat for Hedera (Chain ID 296)
- [ ] Port VolSwap volatility math to `VolatilityMath.sol`
- [ ] Deploy `VolatilityOracle.sol` with Pyth integration on testnet
- [ ] Create HCS topic + relay script

### Week 2 (Feb 24 – Mar 2) — Core Contracts
- [ ] Build `SynthMinter.sol` with HTS precompile integration
- [ ] Build `SynthVault.sol` (collateral logic + liquidations)
- [ ] Wire VolatilityOracle → SynthVault CR reads
- [ ] Unit tests for all three contracts in Foundry

### Week 3 (Mar 3–9) — Attack Vectors + Hardening
- [ ] Port oracle manipulation PoC test from VolSwap
- [ ] Write flash loan CR gaming test
- [ ] Write liquidation sandwich test
- [ ] Add Supra oracle fallback to VolatilityOracle

### Week 4 (Mar 10–16) — Frontend + Integration
- [ ] React frontend: Mint/Burn UI
- [ ] HCS audit feed live component
- [ ] Volatility chart (CR history over time)
- [ ] WalletConnect integration (HashPack + MetaMask)

### Week 5 (Mar 17–23) — Demo + Submission
- [ ] Deploy to mainnet or polished testnet demo
- [ ] Record demo video (show live CR change during high vol event)
- [ ] Write pitch deck
- [ ] Submit before March 23, 11:59PM ET

---

## 9. Judging Score Optimization

| Criterion | Weight | VolSynth's Answer |
|---|---|---|
| **Innovation** | 10% | First synth protocol on Hedera; HCS audit log is novel cross-chain |
| **Feasibility** | 10% | All services exist on Hedera testnet today; founder has built this vol logic before |
| **Execution** | 20% | Working MVP: mint sGOLD with HBAR collateral, dynamic CR, live HCS feed |
| **Integration** | 15% | HTS + HCS + Pyth + Supra + EVM — 5 Hedera services used deeply |
| **Success** | 20% | Every synth minting = new Hedera account + TPS; cross-chain users onboard from ETH |
| **Validation** | 15% | Show market testing: DeFi Discord feedback, testnet user wallets, HCS message count |
| **Pitch** | 10% | Hedera = the only chain where dynamic CRs make economic sense (finality + fees) |

---

## 10. Key Differentiators for Judges

1. **HCS Audit Trail** — No synth protocol anywhere has an immutable, publicly subscribable, real-time log of every risk parameter change. This is a genuine first.

2. **Hedera-native synthetics via HTS** — Synthetic assets are real HTS fungible tokens, not ERC20s on top of ERC20s. Native compliance hooks available.

3. **Attack-vector hardened from day one** — You've already written the flash loan, oracle manipulation, and sandwich tests in VolSwap. Port them. Judges will be impressed by a security-first MVP.

4. **The narrative** — *"Ethereum synths use static collateral ratios because gas costs make dynamic updates prohibitive. Hedera's $0.0001 transactions mean we can update CR every block if needed. That's a fundamentally new risk model for DeFi."*

---

*Built for the Hedera Hello Future Apex Hackathon 2026 | DeFi & Tokenization Track*
