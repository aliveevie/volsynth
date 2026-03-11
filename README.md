# VolSynth Protocol

### Volatility-Adaptive Synthetic Asset Protocol on Hedera

**Hackathon:** Hedera Hello Future Apex 2026 | **Track:** DeFi & Tokenization

---

## What is VolSynth?

VolSynth lets users deposit HBAR collateral to mint **sGOLD** (synthetic gold). A real-time volatility engine using Pyth oracle price feeds dynamically adjusts collateral ratios (130%/150%/200%), and every change is logged immutably on HCS (Hedera Consensus Service).

**One-liner:** *"The only chain with sub-second finality and sub-cent fees where dynamic collateral ratios can actually outpace market volatility — and prove it on-chain."*

---

## Deployed Contracts (Hedera Testnet)

| Contract | Address | Hashscan |
|---|---|---|
| **VolatilityOracle** | `0xAB39e429aB25695B610865A406b59B35F9a2bFB5` | [View on Hashscan](https://hashscan.io/testnet/contract/0xAB39e429aB25695B610865A406b59B35F9a2bFB5) |
| **SynthMinter** | `0x4305BEA4a34Ce24E2503DdE347A5614bA9557f1A` | [View on Hashscan](https://hashscan.io/testnet/contract/0x4305BEA4a34Ce24E2503DdE347A5614bA9557f1A) |
| **SynthVault** | `0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57` | [View on Hashscan](https://hashscan.io/testnet/contract/0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57) |
| **sGOLD Token** | `0.0.8145956` | [View on Hashscan](https://hashscan.io/testnet/token/0.0.8145956) |

**Pyth Oracle (Testnet):** `0xA2aa501b19aff244D90cc15a4Cf739D2725B5729`

**HCS Audit Topic:** [`0.0.8147799`](https://hashscan.io/testnet/topic/0.0.8147799)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React + Vite + Tailwind)           │
│   Dashboard │ Mint/Burn UI │ Position Panel │ HCS Audit Feed        │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ ethers.js v6
┌──────────────────────────▼──────────────────────────────────────────┐
│                     HEDERA EVM LAYER (Chain ID 296)                  │
│                                                                      │
│  ┌─────────────────┐  ┌──────────────────┐  ┌────────────────────┐  │
│  │ VolatilityOracle │  │  SynthVault       │  │  SynthMinter       │  │
│  │ (Pyth + Vol Eng) │  │  (Collateral Mgr) │  │  (HTS Token Mgr)   │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬───────────┘  │
│           │                     │                      │              │
│  ┌────────▼─────────────────────▼──────────────────────▼───────────┐ │
│  │              Pyth Network Price Feeds (Pull Model)               │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                                   │
                    ┌──────────────▼──────────────┐
                    │   HCS Relay (Node.js)        │
                    │   Events → HCS Audit Log     │
                    └─────────────────────────────┘
```

---

## How It Works

1. **Pyth Oracle** feeds real-time XAU/USD and HBAR/USD prices
2. **VolatilityOracle** maintains a 20-observation ring buffer, computes annualized volatility, and classifies into three tiers:
   - **< 15% vol** → 130% collateral ratio (low risk)
   - **15-40% vol** → 150% collateral ratio (medium risk)
   - **> 40% vol** → 200% collateral ratio (high risk)
3. **SynthVault** enforces the dynamic CR when users deposit HBAR to mint sGOLD
4. **SynthMinter** creates and manages sGOLD as a native HTS fungible token
5. **HCS Relay** logs every collateral ratio change immutably on-chain

---

## Project Structure

```
volsynth/
├── contracts/           # Solidity smart contracts (Hardhat)
│   ├── contracts/
│   │   ├── core/        # VolatilityOracle, SynthVault, SynthMinter
│   │   ├── interfaces/  # IVolatilityOracle, ISynthMinter
│   │   ├── hedera/      # HTS precompile interfaces
│   │   └── mocks/       # MockSynthMinter for testing
│   ├── test/            # 13 unit tests
│   └── scripts/         # Deploy & seed scripts
├── relay/               # HCS audit relay (Node.js)
│   └── src/             # Event listener → HCS topic
├── frontend/            # React + Vite + Tailwind
│   └── src/
│       ├── hooks/       # useWallet, useVolatilityOracle, useSynthVault, usePythPrice, useHCSFeed
│       └── components/  # Header, Dashboard, MintBurnPanel, PositionPanel, HCSAuditFeed
└── package.json         # Workspace root
```

---

## Quick Start

```bash
# Install dependencies
npm install
cd contracts && npm install
cd ../relay && npm install
cd ../frontend && npm install

# Run contract tests
cd contracts && npx hardhat test

# Start frontend
cd frontend && npm run dev

# Seed oracle with live Pyth data
cd contracts && ORACLE_ADDRESS=0xAB39e429aB25695B610865A406b59B35F9a2bFB5 \
  npx hardhat run scripts/seedOracle.ts --network hedera_testnet
```

---

## Tech Stack

- **Solidity 0.8.24** — Smart contracts
- **Hardhat** — Compilation, testing, deployment
- **Pyth Network** — Real-time price oracles (pull model)
- **HTS Precompile (0x167)** — Native Hedera token creation
- **HCS** — Immutable audit trail via Hedera Consensus Service
- **React + Vite + Tailwind** — Frontend
- **ethers.js v6** — Contract interaction
- **Recharts** — Price history visualization

---

## Hedera Services Used

| Service | Usage |
|---|---|
| **HTS (Token Service)** | sGOLD is a native HTS fungible token — no ERC20 wrapper |
| **HCS (Consensus Service)** | Every CR change is logged immutably and publicly verifiable |
| **Hedera EVM** | All smart contracts deployed via JSON-RPC relay |
| **Pyth Oracle** | Live XAU/USD and HBAR/USD price feeds |

---

*Built for the Hedera Hello Future Apex Hackathon 2026 | DeFi & Tokenization Track*
