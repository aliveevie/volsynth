import dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../../.env") });

import express from "express";
import cors from "cors";
import { getHCSMessages, getContractEvents, getAuditFeed, getHealth } from "./handlers.js";

const app = express();
const PORT = process.env.PORT || 4040;

app.use(cors());
app.use(express.json());

// Health check
app.get("/api/health", (_req, res) => {
  res.json(getHealth());
});

// HCS messages from mirror node
app.get("/api/hcs/messages", async (_req, res) => {
  try {
    const messages = await getHCSMessages();
    res.json({ messages });
  } catch (error) {
    console.error("GET /api/hcs/messages error:", error);
    res.status(500).json({ error: "Failed to fetch HCS messages" });
  }
});

// Contract events from blockchain
app.get("/api/events", async (_req, res) => {
  try {
    const lookback = parseInt((_req.query.lookback as string) || "5000", 10);
    const events = await getContractEvents(lookback);
    res.json({ events });
  } catch (error) {
    console.error("GET /api/events error:", error);
    res.status(500).json({ error: "Failed to fetch contract events" });
  }
});

// Combined audit feed (HCS + events)
app.get("/api/feed", async (_req, res) => {
  try {
    const feed = await getAuditFeed();
    res.json(feed);
  } catch (error) {
    console.error("GET /api/feed error:", error);
    res.status(500).json({ error: "Failed to fetch audit feed" });
  }
});

app.listen(PORT, () => {
  console.log("=".repeat(50));
  console.log("  VolSynth Relay API Server");
  console.log("=".repeat(50));
  console.log(`  URL: http://localhost:${PORT}`);
  console.log(`  Endpoints:`);
  console.log(`    GET /api/health`);
  console.log(`    GET /api/hcs/messages`);
  console.log(`    GET /api/events`);
  console.log(`    GET /api/feed`);
  console.log("=".repeat(50));
});
