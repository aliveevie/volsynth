import type { VercelRequest, VercelResponse } from "@vercel/node";

const HCS_TOPIC_ID = process.env.HCS_TOPIC_ID || "0.0.8147799";

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=5");

  if (_req.method === "OPTIONS") return res.status(200).end();

  try {
    const response = await fetch(
      `https://testnet.mirrornode.hedera.com/api/v1/topics/${HCS_TOPIC_ID}/messages?limit=25&order=desc`
    );

    if (!response.ok) {
      throw new Error(`Mirror node responded with ${response.status}`);
    }

    const data = (await response.json()) as {
      messages?: {
        consensus_timestamp: string;
        message: string;
        sequence_number: number;
      }[];
    };

    const messages = (data.messages || []).map((msg) => {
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

    res.json({ messages });
  } catch (error) {
    console.error("HCS messages error:", error);
    res.status(500).json({ error: "Failed to fetch HCS messages" });
  }
}
