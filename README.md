<div align="center">

<h1>VolSynth Protocol</h1>

<h3>Volatility‑Adaptive Synthetic Gold on Hedera</h3>

<p>
  <strong>Dynamic collateral. On‑chain proof. Built for real‑time markets.</strong>
</p>

<p>
  <a href="https://volsynth.ibxlab.com/" target="_blank">
    <img src="https://img.shields.io/badge/Live_Demo-VolSynth-%2300A186?style=for-the-badge" alt="VolSynth Live Demo" />
  </a>
  <a href="https://youtu.be/9mPv6EJ7A7k" target="_blank">
    <img src="https://img.shields.io/badge/Watch_Demo-YouTube-red?style=for-the-badge&logo=youtube" alt="Video Demo" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Network-Hedera_Testnet-592C82?style=for-the-badge&logo=hedera" alt="Hedera Testnet" />
  <img src="https://img.shields.io/badge/Oracles-Pyth_Network-772CE8?style=for-the-badge" alt="Pyth Network" />
</p>

</div>

---

### Live Demo & Video

- **Live dApp**: [https://volsynth.ibxlab.com/](https://volsynth.ibxlab.com/)
- **Video walkthrough**: [https://youtu.be/9mPv6EJ7A7k](https://youtu.be/9mPv6EJ7A7k)

---

## What is VolSynth?

VolSynth lets users deposit HBAR collateral to mint **sGOLD** (synthetic gold). A real-time volatility engine using Pyth oracle price feeds dynamically adjusts collateral ratios (130% / 150% / 200%), and every change is logged immutably on HCS (Hedera Consensus Service).

**One-liner:** *"The only chain with sub-second finality and sub-cent fees where dynamic collateral ratios can actually outpace market volatility — and prove it on-chain."*

---

## Key Features

- **Volatility‑adaptive collateral**: Annualized volatility from Pyth feeds drives live CR tiers, tightening or relaxing leverage as markets move.
- **Native sGOLD on HTS**: sGOLD is a first-class Hedera token, not an ERC‑20 wrapper.
- **On‑chain audit trail (HCS)**: Every collateral ratio change and risk event is streamed to a dedicated HCS topic for verifiable analytics.
- **Full-stack reference implementation**: Solidity + Hardhat, Node.js relay, and React/Vite/Tailwind frontend with real‑time charts.
- **Gas‑efficient oracle integration**: Pyth pull model with a compact volatility ring buffer.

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

## Architecture (3D Mental Model)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                           FRONTEND (React + Vite)                         │
│  Tailwind UI · Volatility HUD · Mint/Burn Console · Live HCS Audit Feed  │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ ethers.js v6 (JSON‑RPC)
┌───────────────────────────────▼───────────────────────────────────────────┐
│                        HEDERA EVM LAYER (Chain ID 296)                   │
│                                                                           │
│   ┌──────────────────────┐   ┌────────────────────┐   ┌────────────────┐ │
│   │   VolatilityOracle   │   │    SynthVault      │   │   SynthMinter  │ │
│   │  (Pyth + Vol Engine) │   │ (Collateral Logic) │   │  (HTS Manager) │ │
│   └─────────┬────────────┘   └──────────┬─────────┘   └───────┬────────┘ │
│             │                           │                     │          │
│   ┌─────────▼───────────────────────────▼─────────────────────▼────────┐ │
│   │                  Pyth Network Price Feeds (Pull Model)             │ │
│   └────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                │
                 ┌──────────────▼──────────────┐
                 │     HCS Relay (Node.js)     │
                 │  Contract Events → HCS Log  │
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
