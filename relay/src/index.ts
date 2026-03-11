import {
  Client,
  TopicMessageSubmitTransaction,
  PrivateKey,
  AccountId,
} from "@hashgraph/sdk";
import { ethers } from "ethers";
import {
  config,
  ORACLE_ADDRESS,
  VAULT_ADDRESS,
  VolatilityOracleABI,
  SynthVaultABI,
} from "./config.js";

const POLL_INTERVAL_MS = 10_000;
const INITIAL_BLOCK_LOOKBACK = 100;

let lastProcessedBlock: number | null = null;

async function submitToHCS(
  client: Client,
  topicId: string,
  message: string
): Promise<void> {
  const submitTx = new TopicMessageSubmitTransaction()
    .setTopicId(topicId)
    .setMessage(message);

  const txResponse = await submitTx.execute(client);
  const receipt = await txResponse.getReceipt(client);
  console.log(
    `  -> HCS submit status: ${receipt.status} | seq: ${receipt.topicSequenceNumber}`
  );
}

async function processEvents(
  provider: ethers.JsonRpcProvider,
  oracleContract: ethers.Contract | null,
  vaultContract: ethers.Contract | null,
  client: Client,
  topicId: string
): Promise<void> {
  const currentBlock = await provider.getBlockNumber();

  if (lastProcessedBlock === null) {
    lastProcessedBlock = Math.max(0, currentBlock - INITIAL_BLOCK_LOOKBACK);
    console.log(
      `First run — scanning from block ${lastProcessedBlock} to ${currentBlock}`
    );
  }

  if (currentBlock <= lastProcessedBlock) {
    return;
  }

  const fromBlock = lastProcessedBlock + 1;
  const toBlock = currentBlock;

  // Process VolatilityOracle events
  if (oracleContract) {
    try {
      const crFilter = oracleContract.filters.CollateralRatioUpdated();
      const crEvents = await oracleContract.queryFilter(
        crFilter,
        fromBlock,
        toBlock
      );

      for (const event of crEvents) {
        const log = event as ethers.EventLog;
        const message = JSON.stringify({
          event: "CR_UPDATE",
          timestamp: Date.now(),
          old_cr: log.args[0].toString(),
          new_cr: log.args[1].toString(),
          volatility_bps: log.args[2].toString(),
          block: log.blockNumber,
        });

        console.log(`[CR_UPDATE] block ${log.blockNumber}`);
        await submitToHCS(client, topicId, message);
      }
    } catch (error) {
      console.error("Error processing Oracle events:", error);
    }
  }

  // Process SynthVault events
  if (vaultContract) {
    try {
      // PositionOpened
      const openedFilter = vaultContract.filters.PositionOpened();
      const openedEvents = await vaultContract.queryFilter(
        openedFilter,
        fromBlock,
        toBlock
      );

      for (const event of openedEvents) {
        const log = event as ethers.EventLog;
        const message = JSON.stringify({
          event: "POSITION_OPENED",
          user: log.args[0],
          collateral: log.args[1].toString(),
          synth_amount: log.args[2].toString(),
          block: log.blockNumber,
        });

        console.log(`[POSITION_OPENED] block ${log.blockNumber}`);
        await submitToHCS(client, topicId, message);
      }
    } catch (error) {
      console.error("Error processing PositionOpened events:", error);
    }

    try {
      // PositionClosed
      const closedFilter = vaultContract.filters.PositionClosed();
      const closedEvents = await vaultContract.queryFilter(
        closedFilter,
        fromBlock,
        toBlock
      );

      for (const event of closedEvents) {
        const log = event as ethers.EventLog;
        const message = JSON.stringify({
          event: "POSITION_CLOSED",
          user: log.args[0],
          collateral: log.args[1].toString(),
          synth_amount: log.args[2].toString(),
          block: log.blockNumber,
        });

        console.log(`[POSITION_CLOSED] block ${log.blockNumber}`);
        await submitToHCS(client, topicId, message);
      }
    } catch (error) {
      console.error("Error processing PositionClosed events:", error);
    }

    try {
      // PositionLiquidated
      const liquidatedFilter = vaultContract.filters.PositionLiquidated();
      const liquidatedEvents = await vaultContract.queryFilter(
        liquidatedFilter,
        fromBlock,
        toBlock
      );

      for (const event of liquidatedEvents) {
        const log = event as ethers.EventLog;
        const message = JSON.stringify({
          event: "POSITION_LIQUIDATED",
          user: log.args[0],
          liquidator: log.args[1],
          collateral: log.args[2].toString(),
          synth_debt: log.args[3].toString(),
          block: log.blockNumber,
        });

        console.log(`[POSITION_LIQUIDATED] block ${log.blockNumber}`);
        await submitToHCS(client, topicId, message);
      }
    } catch (error) {
      console.error("Error processing PositionLiquidated events:", error);
    }
  }

  lastProcessedBlock = toBlock;
}

async function main(): Promise<void> {
  if (!config.hcsTopicId || config.hcsTopicId === "0.0.0000000" || config.hcsTopicId === "0.0.xxxxx") {
    console.error(
      "Error: HCS_TOPIC_ID must be set in .env. Run `npm run create-topic` first."
    );
    process.exit(1);
  }

  // Resolve operator credentials — support both ED25519 and ECDSA
  let operatorKey: PrivateKey;
  let operatorAccountId: string;

  if (config.hederaAccountId && config.hederaPrivateKey &&
      config.hederaAccountId !== "0.0.xxxxx" && config.hederaPrivateKey !== "302e...") {
    operatorKey = PrivateKey.fromStringED25519(config.hederaPrivateKey);
    operatorAccountId = config.hederaAccountId;
  } else if (config.deployerPrivateKey) {
    const rawKey = config.deployerPrivateKey.startsWith("0x")
      ? config.deployerPrivateKey.slice(2)
      : config.deployerPrivateKey;
    operatorKey = PrivateKey.fromStringECDSA(rawKey);

    // Look up account ID from mirror node
    const evmAddress = `0x${operatorKey.publicKey.toEvmAddress()}`;
    const resp = await fetch(
      `https://testnet.mirrornode.hedera.com/api/v1/accounts/${evmAddress}`
    );
    const data = await resp.json() as { account?: string };
    if (!data.account) {
      console.error("Could not resolve Hedera account ID from ECDSA key.");
      process.exit(1);
    }
    operatorAccountId = data.account;
  } else {
    console.error("Error: No credentials found. Set HEDERA_ACCOUNT_ID + HEDERA_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY");
    process.exit(1);
  }

  // Startup banner
  console.log("=".repeat(60));
  console.log("  VolSynth HCS Relay");
  console.log("=".repeat(60));
  console.log(`  Hedera Account : ${operatorAccountId}`);
  console.log(`  HCS Topic      : ${config.hcsTopicId}`);
  console.log(`  RPC URL         : ${config.rpcUrl}`);
  console.log(`  Oracle Contract : ${ORACLE_ADDRESS || "(not set)"}`);
  console.log(`  Vault Contract  : ${VAULT_ADDRESS || "(not set)"}`);
  console.log(`  Poll Interval   : ${POLL_INTERVAL_MS / 1000}s`);
  console.log("=".repeat(60));

  // Initialize Hedera client
  const client = Client.forTestnet();
  client.setOperator(operatorAccountId, operatorKey);

  // Initialize ethers provider
  const provider = new ethers.JsonRpcProvider(config.rpcUrl);

  // Create contract instances (only if addresses are configured)
  let oracleContract: ethers.Contract | null = null;
  let vaultContract: ethers.Contract | null = null;

  if (ORACLE_ADDRESS) {
    oracleContract = new ethers.Contract(
      ORACLE_ADDRESS,
      VolatilityOracleABI,
      provider
    );
    console.log("VolatilityOracle contract listener initialized.");
  } else {
    console.warn("Warning: ORACLE_ADDRESS not set — skipping Oracle events.");
  }

  if (VAULT_ADDRESS) {
    vaultContract = new ethers.Contract(
      VAULT_ADDRESS,
      SynthVaultABI,
      provider
    );
    console.log("SynthVault contract listener initialized.");
  } else {
    console.warn("Warning: VAULT_ADDRESS not set — skipping Vault events.");
  }

  if (!oracleContract && !vaultContract) {
    console.error(
      "Error: Neither ORACLE_ADDRESS nor VAULT_ADDRESS is set. Nothing to relay."
    );
    process.exit(1);
  }

  console.log("\nRelay started. Polling for events...\n");

  // Run immediately once, then set interval
  await processEvents(
    provider,
    oracleContract,
    vaultContract,
    client,
    config.hcsTopicId
  ).catch((error) => {
    console.error("Error in initial poll:", error);
  });

  setInterval(async () => {
    try {
      await processEvents(
        provider,
        oracleContract,
        vaultContract,
        client,
        config.hcsTopicId
      );
    } catch (error) {
      console.error("Error during event poll:", error);
    }
  }, POLL_INTERVAL_MS);
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
