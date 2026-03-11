import type { VercelRequest, VercelResponse } from "@vercel/node";

const HCS_TOPIC_ID = process.env.HCS_TOPIC_ID || "0.0.8147799";
const ORACLE_ADDRESS = process.env.ORACLE_ADDRESS || "0xAB39e429aB25695B610865A406b59B35F9a2bFB5";
const VAULT_ADDRESS = process.env.VAULT_ADDRESS || "0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57";
const RPC_URL = process.env.HEDERA_TESTNET_RPC || "https://testnet.hashio.io/api";

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (_req.method === "OPTIONS") return res.status(200).end();

  res.json({
    status: "ok",
    service: "volsynth-relay",
    topicId: HCS_TOPIC_ID,
    oracleAddress: ORACLE_ADDRESS,
    vaultAddress: VAULT_ADDRESS,
    rpcUrl: RPC_URL,
    timestamp: new Date().toISOString(),
  });
}
