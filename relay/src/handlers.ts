import { ethers } from "ethers";

const RPC_URL = process.env.HEDERA_TESTNET_RPC || "https://testnet.hashio.io/api";
const HCS_TOPIC_ID = process.env.HCS_TOPIC_ID || "0.0.8147799";
const ORACLE_ADDRESS = process.env.ORACLE_ADDRESS || "0xAB39e429aB25695B610865A406b59B35F9a2bFB5";
const VAULT_ADDRESS = process.env.VAULT_ADDRESS || "0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57";

interface AuditMessage {
  consensusTimestamp: string;
  message: Record<string, unknown>;
  sequenceNumber: number;
}

// ---- HCS Messages from Mirror Node ----
export async function getHCSMessages(): Promise<AuditMessage[]> {
  const response = await fetch(
    `https://testnet.mirrornode.hedera.com/api/v1/topics/${HCS_TOPIC_ID}/messages?limit=25&order=desc`
  );

  if (!response.ok) {
    throw new Error(`Mirror node responded with ${response.status}`);
  }

  const data = await response.json() as {
    messages?: { consensus_timestamp: string; message: string; sequence_number: number }[];
  };

  return (data.messages || []).map((msg) => {
    let decoded: Record<string, unknown> = {};
    try {
      const raw = Buffer.from(msg.message, "base64").toString("utf-8");
      decoded = JSON.parse(raw);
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

// ---- Contract Events from Blockchain ----
export async function getContractEvents(lookback = 5000): Promise<AuditMessage[]> {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const messages: AuditMessage[] = [];

  const currentBlock = await provider.getBlockNumber();
  const fromBlock = Math.max(0, currentBlock - lookback);

  // Oracle CR events
  const oracleContract = new ethers.Contract(
    ORACLE_ADDRESS,
    ["event CollateralRatioUpdated(uint256 oldRatio, uint256 newRatio, uint256 volatilityBps, uint256 timestamp)"],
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
      messages.push({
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
  } catch (e) {
    console.warn("Failed to fetch oracle events:", e);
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
    { filter: vaultContract.filters.PositionOpened(), name: "POSITION_OPENED", seqOffset: 1 },
    { filter: vaultContract.filters.PositionClosed(), name: "POSITION_CLOSED", seqOffset: 2 },
    { filter: vaultContract.filters.PositionLiquidated(), name: "POSITION_LIQUIDATED", seqOffset: 3 },
  ];

  for (const cfg of eventConfigs) {
    try {
      const events = await vaultContract.queryFilter(cfg.filter, fromBlock, currentBlock);
      for (const event of events) {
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

        messages.push({
          consensusTimestamp: String(block?.timestamp || Math.floor(Date.now() / 1000)),
          message: msg,
          sequenceNumber: log.blockNumber * 10 + cfg.seqOffset,
        });
      }
    } catch (e) {
      console.warn(`Failed to fetch ${cfg.name} events:`, e);
    }
  }

  messages.sort((a, b) => Number(b.consensusTimestamp) - Number(a.consensusTimestamp));
  return messages.slice(0, 25);
}

// ---- Combined: HCS + contract events ----
export async function getAuditFeed(): Promise<{
  hcs: AuditMessage[];
  events: AuditMessage[];
  topicId: string;
}> {
  const [hcs, events] = await Promise.all([
    getHCSMessages().catch(() => [] as AuditMessage[]),
    getContractEvents().catch(() => [] as AuditMessage[]),
  ]);

  return { hcs, events, topicId: HCS_TOPIC_ID };
}

// ---- Health check ----
export function getHealth() {
  return {
    status: "ok",
    service: "volsynth-relay",
    topicId: HCS_TOPIC_ID,
    oracleAddress: ORACLE_ADDRESS,
    vaultAddress: VAULT_ADDRESS,
    rpcUrl: RPC_URL,
    timestamp: new Date().toISOString(),
  };
}
