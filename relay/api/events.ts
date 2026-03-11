import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ethers } from "ethers";

const RPC_URL = process.env.HEDERA_TESTNET_RPC || "https://testnet.hashio.io/api";
const ORACLE_ADDRESS = process.env.ORACLE_ADDRESS || "0xAB39e429aB25695B610865A406b59B35F9a2bFB5";
const VAULT_ADDRESS = process.env.VAULT_ADDRESS || "0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57";

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=10");

  if (_req.method === "OPTIONS") return res.status(200).end();

  try {
    const lookback = parseInt((_req.query.lookback as string) || "5000", 10);
    const provider = new ethers.JsonRpcProvider(RPC_URL);
    const events: {
      consensusTimestamp: string;
      message: Record<string, unknown>;
      sequenceNumber: number;
    }[] = [];

    const currentBlock = await provider.getBlockNumber();
    const fromBlock = Math.max(0, currentBlock - lookback);

    // Oracle CR events
    const oracleContract = new ethers.Contract(
      ORACLE_ADDRESS,
      [
        "event CollateralRatioUpdated(uint256 oldRatio, uint256 newRatio, uint256 volatilityBps, uint256 timestamp)",
      ],
      provider
    );

    try {
      const crEvents = await oracleContract.queryFilter(
        oracleContract.filters.CollateralRatioUpdated(),
        fromBlock,
        currentBlock
      );
      for (const event of crEvents) {
        const log = event as ethers.EventLog;
        const block = await log.getBlock();
        events.push({
          consensusTimestamp: String(
            block?.timestamp || Math.floor(Date.now() / 1000)
          ),
          message: {
            event: "CR_UPDATE",
            old_cr: log.args[0].toString(),
            new_cr: log.args[1].toString(),
            volatility_bps: log.args[2].toString(),
            block: log.blockNumber,
            source: "contract_event",
          },
          sequenceNumber: log.blockNumber,
        });
      }
    } catch (e) {
      console.warn("Oracle events error:", e);
    }

    // Vault events
    const vaultContract = new ethers.Contract(
      VAULT_ADDRESS,
      [
        "event PositionOpened(address indexed user, uint256 collateral, uint256 synthAmount)",
        "event PositionClosed(address indexed user, uint256 collateral, uint256 synthAmount)",
        "event PositionLiquidated(address indexed user, address indexed liquidator, uint256 collateral, uint256 synthDebt)",
      ],
      provider
    );

    const eventConfigs = [
      { filter: vaultContract.filters.PositionOpened(), name: "POSITION_OPENED", offset: 1 },
      { filter: vaultContract.filters.PositionClosed(), name: "POSITION_CLOSED", offset: 2 },
      { filter: vaultContract.filters.PositionLiquidated(), name: "POSITION_LIQUIDATED", offset: 3 },
    ];

    for (const cfg of eventConfigs) {
      try {
        const logs = await vaultContract.queryFilter(cfg.filter, fromBlock, currentBlock);
        for (const event of logs) {
          const log = event as ethers.EventLog;
          const block = await log.getBlock();
          const msg: Record<string, unknown> = {
            event: cfg.name,
            block: log.blockNumber,
            source: "contract_event",
          };

          if (cfg.name === "POSITION_LIQUIDATED") {
            msg.account = log.args[0];
            msg.liquidator = log.args[1];
            msg.collateral = ethers.formatEther(log.args[2]);
            msg.synth_debt = ethers.formatUnits(log.args[3], 8);
          } else {
            msg.account = log.args[0];
            msg.collateral = ethers.formatEther(log.args[1]);
            msg.synth_amount = ethers.formatUnits(log.args[2], 8);
          }

          events.push({
            consensusTimestamp: String(block?.timestamp || Math.floor(Date.now() / 1000)),
            message: msg,
            sequenceNumber: log.blockNumber * 10 + cfg.offset,
          });
        }
      } catch (e) {
        console.warn(`${cfg.name} events error:`, e);
      }
    }

    events.sort((a, b) => Number(b.consensusTimestamp) - Number(a.consensusTimestamp));
    res.json({ events: events.slice(0, 25) });
  } catch (error) {
    console.error("Contract events error:", error);
    res.status(500).json({ error: "Failed to fetch contract events" });
  }
}
