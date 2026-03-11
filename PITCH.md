# VolSynth Protocol — Pitch Deck

### Volatility-Adaptive Synthetic Assets on Hedera

**Hedera Hello Future Apex 2026 | DeFi & Tokenization Track**

---

## Slide 1: The Problem

### Static collateral ratios are a ticking time bomb.

Every synthetic asset protocol today — MakerDAO, Synthetix, Mirror — uses **fixed collateral ratios** (typically 150%).

This creates two failure modes:

| Market Condition | What Happens | Who Loses |
|---|---|---|
| **Low volatility** | Users lock up 150% when 120% would be safe | Capital is trapped, yields suffer |
| **High volatility** | 150% isn't enough, cascading liquidations | Users get wiped out in minutes |

**The root cause:** Collateral ratios don't respond to risk in real-time.

---

## Slide 2: The Solution

### VolSynth: Collateral ratios that breathe with the market.

VolSynth is a synthetic asset protocol where collateral requirements **automatically adjust** based on live market volatility.

```
         Low Volatility          Medium Volatility         High Volatility
         (< 15% annualized)      (15-40%)                  (> 40%)

         ┌──────────┐            ┌──────────┐              ┌──────────┐
         │  CR: 130% │            │  CR: 150% │              │  CR: 200% │
         │  Capital  │            │  Balanced │              │  Maximum  │
         │  Efficient│            │  Risk     │              │  Safety   │
         └──────────┘            └──────────┘              └──────────┘
```

**Calm markets** = less collateral locked = better capital efficiency

**Volatile markets** = more collateral required = fewer liquidations

---

## Slide 3: Why This Only Works on Hedera

### Three properties make Hedera the *only* viable chain for dynamic collateral ratios.

| Property | Hedera | Ethereum | Why It Matters |
|---|---|---|---|
| **Transaction cost** | ~$0.0001 | $2-50+ | CR updates every block become economically viable |
| **Finality** | 3-5 seconds | 12+ minutes | Risk parameters update faster than markets can move |
| **HCS (Consensus Service)** | Native | N/A | Every CR change is logged immutably — verifiable by anyone |

> *"The only chain with sub-second finality and sub-cent fees where dynamic collateral ratios can actually outpace market volatility — and prove it on-chain."*

---

## Slide 4: How It Works

### From price feed to collateral ratio in one transaction.

```
   Pyth Oracle (XAU/USD + HBAR/USD)
              │
              ▼
   ┌──────────────────────┐
   │   VolatilityOracle    │    20-observation ring buffer
   │                        │    Annualized std dev of returns
   │   Compute Volatility   │───► Classify into LOW / MED / HIGH
   └──────────┬─────────────┘
              │
              ▼
   ┌──────────────────────┐
   │     SynthVault        │    Enforces dynamic CR on every
   │                        │    mint, burn, and liquidation
   │   Collateral Manager   │
   └──────────┬─────────────┘
              │
              ▼
   ┌──────────────────────┐
   │     SynthMinter       │    sGOLD = native HTS token
   │                        │    Not an ERC20 wrapper
   │   HTS Token Manager   │
   └──────────┬─────────────┘
              │
              ▼
   ┌──────────────────────┐
   │     HCS Audit Log     │    Every CR change logged
   │                        │    immutably on-chain
   │   Transparency Layer   │
   └────────────────────────┘
```

---

## Slide 5: Product — Mint sGOLD

### Deposit HBAR. Mint synthetic gold. Collateral adjusts automatically.

**User flow:**

1. Connect MetaMask to Hedera Testnet
2. Enter desired sGOLD amount
3. App calculates required HBAR collateral based on **current** CR tier
4. One-click mint — collateral locked, sGOLD minted to wallet
5. Position health monitored in real-time

**Key UX details:**
- Required collateral shown in real-time with live gold + HBAR prices
- Health factor bar (green/yellow/red) shows liquidation distance
- Burn sGOLD anytime to reclaim proportional collateral

---

## Slide 6: The Volatility Engine

### On-chain risk computation, not a black box.

```
Price Observation #1:  $3,241.50
Price Observation #2:  $3,238.20   →  Return: -0.10%
Price Observation #3:  $3,255.80   →  Return: +0.54%
Price Observation #4:  $3,249.10   →  Return: -0.21%
         ...
Price Observation #20: $3,267.40   →  Return: +0.12%

Realized Volatility = σ(returns) × √365 × 10000

       vol < 1500 bps (15%)  →  CR = 130%
  1500 ≤ vol < 4000 bps      →  CR = 150%
       vol ≥ 4000 bps (40%)  →  CR = 200%
```

- **20-observation ring buffer** — lightweight, gas-efficient
- **Annualized standard deviation** — industry-standard risk metric
- **Three-tier classification** — simple, predictable, auditable
- **Anyone can trigger** an oracle update — fully permissionless

---

## Slide 7: HCS Audit Trail — The Differentiator

### Every risk decision, permanently on-chain.

No synthetic protocol on any chain has an immutable, publicly subscribable, real-time log of every risk parameter change.

**HCS message format:**
```json
{
  "event": "CR_UPDATE",
  "timestamp": 1741500000,
  "old_cr": 15000,
  "new_cr": 20000,
  "volatility_bps": 4200,
  "block": 7483920
}
```

**Why this matters:**

- **Regulators** can verify protocol risk management decisions
- **Users** can audit that the protocol behaves as documented
- **Researchers** get a complete, timestamped dataset of volatility events
- **No other chain** has a native consensus-level audit service

---

## Slide 8: Hedera Services — Deep Integration

| Hedera Service | How VolSynth Uses It |
|---|---|
| **HTS (Token Service)** | sGOLD is a native HTS fungible token — created via the `0x167` precompile, not an ERC20 wrapper. Built-in compliance hooks available. |
| **HCS (Consensus Service)** | Every collateral ratio change is logged as a structured message on an HCS topic — immutable, publicly verifiable, finalized in seconds. |
| **Hedera EVM** | All three smart contracts deployed via JSON-RPC relay. Full Solidity/Hardhat compatibility. |
| **Pyth on Hedera** | Pull-model oracle for live XAU/USD and HBAR/USD price feeds powering the volatility engine. |

**This is not an Ethereum port.** VolSynth uses Hedera-native services that have no equivalent on other chains.

---

## Slide 9: Live on Testnet

### Fully deployed and functional. Not a whitepaper.

| Contract | Testnet Address | Verified |
|---|---|---|
| **VolatilityOracle** | `0xAB39e429...F9a2bFB5` | [Hashscan](https://hashscan.io/testnet/contract/0xAB39e429aB25695B610865A406b59B35F9a2bFB5) |
| **SynthMinter** | `0x4305BEA4...9557f1A` | [Hashscan](https://hashscan.io/testnet/contract/0x4305BEA4a34Ce24E2503DdE347A5614bA9557f1A) |
| **SynthVault** | `0xc6d620DE...06f8Fc57` | [Hashscan](https://hashscan.io/testnet/contract/0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57) |
| **sGOLD Token** | `0.0.8145956` | [Hashscan](https://hashscan.io/testnet/token/0.0.8145956) |

**What works today:**
- Deposit HBAR, mint sGOLD with dynamic collateral ratio
- Burn sGOLD, reclaim HBAR collateral
- Update oracle with live Pyth price data
- View position health factor in real-time
- Full React frontend with MetaMask integration

---

## Slide 10: Tech Stack

```
┌─────────────────────────────────────────────────────────┐
│  FRONTEND         React + Vite + Tailwind + Recharts    │
│  INTERACTION      ethers.js v6                          │
│  CONTRACTS        Solidity 0.8.24 (Hardhat)             │
│  ORACLE           Pyth Network (pull model)             │
│  TOKEN LAYER      HTS Precompile (0x167)                │
│  AUDIT LAYER      HCS (Hedera Consensus Service)        │
│  NETWORK          Hedera EVM (Chain ID 296)             │
│  TESTING          13 unit tests (Hardhat + MockPyth)    │
└─────────────────────────────────────────────────────────┘
```

**Lines of code:** ~2,500 (contracts + frontend + relay)

**Test coverage:** Volatility computation, CR classification, deposit/mint, burn/withdraw, liquidation detection, liquidation execution, event emission

---

## Slide 11: Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (React + Vite + Tailwind)                │
│     Dashboard  │  Mint/Burn UI  │  Position Panel  │  HCS Feed      │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ ethers.js v6
┌──────────────────────────▼──────────────────────────────────────────┐
│                     HEDERA EVM LAYER (Chain ID 296)                  │
│                                                                      │
│  ┌─────────────────┐  ┌──────────────────┐  ┌────────────────────┐  │
│  │ VolatilityOracle │  │   SynthVault      │  │   SynthMinter      │  │
│  │ Pyth + Vol Engine│  │  Collateral Mgr   │  │   HTS Token Mgr    │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬───────────┘  │
│           │                     │                      │              │
│  ┌────────▼─────────────────────▼──────────────────────▼───────────┐ │
│  │              Pyth Network Price Feeds (Pull Model)               │ │
│  └───────────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────────┘
                                   │
                    ┌──────────────▼──────────────┐
                    │    HCS Relay (Node.js)       │
                    │    Events → Audit Log        │
                    └─────────────────────────────┘
```

---

## Slide 12: Market Opportunity

### $2.3B+ locked in synthetic asset protocols — all using static collateral.

| Protocol | Chain | Collateral Ratio | Dynamic? |
|---|---|---|---|
| MakerDAO (DAI) | Ethereum | 150% fixed | No |
| Synthetix (sUSD) | Ethereum/Optimism | 400% fixed | No |
| Mirror (mAssets) | Terra (defunct) | 150% fixed | No |
| **VolSynth (sGOLD)** | **Hedera** | **130-200% dynamic** | **Yes** |

**Capital efficiency gain:** In low-volatility periods, VolSynth users lock **13-35% less collateral** than competitors — freeing capital for other DeFi activities.

**Safety gain:** In high-volatility periods, VolSynth automatically increases requirements **before** cascading liquidations begin.

---

## Slide 13: Roadmap

### From hackathon MVP to production protocol.

| Phase | Timeline | Milestone |
|---|---|---|
| **MVP (Current)** | March 2026 | sGOLD on Hedera Testnet with dynamic CR + HCS audit |
| **Mainnet Launch** | Q2 2026 | sGOLD on Hedera Mainnet, security audit completed |
| **Multi-Asset** | Q3 2026 | Add sBTC, sETH, sSOL synthetic assets |
| **Cross-Chain** | Q4 2026 | Accept ETH/USDC collateral via LayerZero bridge |
| **Governance** | 2027 | VOL governance token, community-managed risk parameters |

---

## Slide 14: Team

### Built by builders.

- Deep experience in DeFi protocol development and volatility modeling
- Prior work on volatility-based AMM fee systems (VolSwap)
- Hands-on expertise with Hedera's native services (HTS, HCS, EVM)
- Full-stack: Solidity smart contracts, React frontend, Node.js infrastructure

---

## Slide 15: The Ask

### What we need to go from hackathon to production.

1. **Security audit** — Professional review of the volatility engine and vault logic
2. **Hedera ecosystem support** — Integration with HashPack wallet, mainnet deployment credits
3. **Oracle partnerships** — Additional price feed sources for redundancy
4. **Community** — Early users to stress-test the dynamic CR system on testnet

---

## Slide 16: Summary

### VolSynth in 30 seconds.

**Problem:** Every synth protocol uses static collateral ratios — too much capital locked in calm markets, not enough protection in volatile ones.

**Solution:** A volatility engine that reads live Pyth price feeds, computes realized volatility on-chain, and automatically adjusts collateral ratios across three tiers (130% / 150% / 200%).

**Why Hedera:** Sub-cent transaction costs make per-block CR updates viable. HCS provides an immutable audit trail no other chain can match natively.

**Status:** Live on Hedera Testnet with 3 deployed contracts, native HTS sGOLD token, full React frontend, and 13 passing unit tests.

**The bottom line:** VolSynth turns collateral management from a static parameter into a living, auditable risk engine — and Hedera is the only chain where this is economically and technically feasible.

---

*VolSynth Protocol | Hedera Hello Future Apex 2026 | DeFi & Tokenization Track*
