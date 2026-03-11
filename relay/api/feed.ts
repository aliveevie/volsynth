import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ethers } from "ethers";

const HCS_TOPIC_ID = process.env.HCS_TOPIC_ID || "0.0.8147799";
const RPC_URL = process.env.HEDERA_TESTNET_RPC || "https://testnet.hashio.io/api";
const ORACLE_ADDRESS = process.env.ORACLE_ADDRESS || "0xAB39e429aB25695B610865A406b59B35F9a2bFB5";
const VAULT_ADDRESS = process.env.VAULT_ADDRESS || "0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57";

interface AuditMessage {
  consensusTimestamp: string;
  message: Record<string, unknown>;
  sequenceNumber: number;
}

async function fetchHCS(): Promise<AuditMessage[]> {
  const response = await fetch(
    `https://testnet.mirrornode.hedera.com/api/v1/topics/${HCS_TOPIC_ID}/messages?limit=25&order=desc`
  );
  if (!response.ok) return [];
  const data = (await response.json()) as {
    messages?: { consensus_timestamp: string; message: string; sequence_number: number }[];
  };
  return (data.messages || []).map((msg) => {
    let decoded: Record<string, unknown> = {};
    try {
      decoded = JSON.parse(Buffer.from(msg.message, "base64").toString("utf-8"));
    } catch {
      decoded = { raw: msg.message };
    }
    return {
      consensusTimestamp: msg.consensus_timestamp,
      message: decoded,
      sequenceNumber: msg.sequence_number,
    };
  });
}

async function fetchEvents(): Promise<AuditMessage[]> {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const events: AuditMessage[] = [];
  const currentBlock = await provider.getBlockNumber();
  const fromBlock = Math.max(0, currentBlock - 5000);

  const oracleContract = new ethers.Contract(
    ORACLE_ADDRESS,
    ["event CollateralRatioUpdated(uint256 oldRatio, uint256 newRatio, uint256 volatilityBps, uint256 timestamp)"],
    provider
  );

  try {
    const crEvents = await oracleContract.queryFilter(
      oracleContract.filters.CollateralRatioUpdated(), fromBlock, currentBlock
    );
    for (const event of crEvents) {
      const log = event as ethers.EventLog;
      const block = await log.getBlock();
      events.push({
        consensusTimestamp: String(block?.timestamp || Math.floor(Date.now() / 1000)),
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
  } catch { /* skip */ }

  const vaultContract = new ethers.Contract(
    VAULT_ADDRESS,
    [
      "event PositionOpened(address indexed user, uint256 collateral, uint256 synthAmount)",
      "event PositionClosed(address indexed user, uint256 collateral, uint256 synthAmount)",
      "event PositionLiquidated(address indexed user, address indexed liquidator, uint256 collateral, uint256 synthDebt)",
    ],
    provider
  );

  for (const [name, offset] of [["PositionOpened", 1], ["PositionClosed", 2], ["PositionLiquidated", 3]] as const) {
    try {
      const logs = await vaultContract.queryFilter(
        vaultContract.filters[name](), fromBlock, currentBlock
      );
      for (const event of logs) {
        const log = event as ethers.EventLog;
        const block = await log.getBlock();
        const eventName = name === "PositionOpened" ? "POSITION_OPENED"
          : name === "PositionClosed" ? "POSITION_CLOSED" : "POSITION_LIQUIDATED";
        const msg: Record<string, unknown> = { event: eventName, block: log.blockNumber, source: "contract_event" };

        if (name === "PositionLiquidated") {
          msg.account = log.args[0]; msg.liquidator = log.args[1];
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
          sequenceNumber: (log.blockNumber as number) * 10 + offset,
        });
      }
    } catch { /* skip */ }
  }

  events.sort((a, b) => Number(b.consensusTimestamp) - Number(a.consensusTimestamp));
  return events.slice(0, 25);
}

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=5");

  if (_req.method === "OPTIONS") return res.status(200).end();

  try {
    const [hcs, events] = await Promise.all([
      fetchHCS().catch(() => [] as AuditMessage[]),
      fetchEvents().catch(() => [] as AuditMessage[]),
    ]);

    res.json({ hcs, events, topicId: HCS_TOPIC_ID });
  } catch (error) {
    console.error("Feed error:", error);
    res.status(500).json({ error: "Failed to fetch audit feed" });
  }
}
