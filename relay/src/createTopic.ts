import {
  Client,
  TopicCreateTransaction,
  PrivateKey,
  AccountId,
} from "@hashgraph/sdk";
import { config } from "./config.js";

async function main(): Promise<void> {
  // Support both ED25519 (HEDERA_PRIVATE_KEY) and ECDSA (DEPLOYER_PRIVATE_KEY)
  let operatorKey: PrivateKey;
  let operatorAccountId: string;

  if (config.hederaAccountId && config.hederaPrivateKey &&
      config.hederaAccountId !== "0.0.xxxxx" && config.hederaPrivateKey !== "302e...") {
    // Use Hedera SDK credentials (ED25519)
    operatorKey = PrivateKey.fromStringED25519(config.hederaPrivateKey);
    operatorAccountId = config.hederaAccountId;
    console.log("Using Hedera ED25519 credentials");
  } else if (config.deployerPrivateKey) {
    // Use ECDSA deployer key
    const rawKey = config.deployerPrivateKey.startsWith("0x")
      ? config.deployerPrivateKey.slice(2)
      : config.deployerPrivateKey;
    operatorKey = PrivateKey.fromStringECDSA(rawKey);

    // Derive EVM address and look up Hedera account ID from mirror node
    const evmAddress = `0x${operatorKey.publicKey.toEvmAddress()}`;
    console.log(`Derived EVM address: ${evmAddress}`);
    console.log("Looking up Hedera account ID from mirror node...");

    const response = await fetch(
      `https://testnet.mirrornode.hedera.com/api/v1/accounts?account.publickey=${operatorKey.publicKey.toStringRaw()}&limit=1`
    );
    const data = await response.json() as { accounts?: { account: string }[] };

    if (!data.accounts || data.accounts.length === 0) {
      // Try by EVM address
      const resp2 = await fetch(
        `https://testnet.mirrornode.hedera.com/api/v1/accounts/${evmAddress}`
      );
      const data2 = await resp2.json() as { account?: string };
      if (!data2.account) {
        console.error("Could not find Hedera account for this key. Please set HEDERA_ACCOUNT_ID in .env");
        process.exit(1);
      }
      operatorAccountId = data2.account;
    } else {
      operatorAccountId = data.accounts[0].account;
    }
    console.log(`Using ECDSA credentials, Account: ${operatorAccountId}`);
  } else {
    console.error("Error: No valid credentials found. Set either:");
    console.error("  - HEDERA_ACCOUNT_ID + HEDERA_PRIVATE_KEY (ED25519)");
    console.error("  - DEPLOYER_PRIVATE_KEY (ECDSA)");
    process.exit(1);
  }

  const client = Client.forTestnet();
  client.setOperator(AccountId.fromString(operatorAccountId), operatorKey);

  console.log("\nCreating HCS topic for VolSynth Audit Log...");
  console.log(`Operator account: ${operatorAccountId}`);

  const transaction = new TopicCreateTransaction()
    .setTopicMemo("VolSynth Protocol - Audit Log");

  const txResponse = await transaction.execute(client);
  const receipt = await txResponse.getReceipt(client);
  const topicId = receipt.topicId;

  console.log(`\nTopic created successfully!`);
  console.log(`Topic ID: ${topicId}`);
  console.log(`\nHashscan: https://hashscan.io/testnet/topic/${topicId}`);
  console.log(`\nUpdate the following in your .env and frontend/src/config/contracts.ts:`);
  console.log(`  HCS_TOPIC_ID=${topicId}`);

  client.close();
}

main().catch((error) => {
  console.error("Failed to create topic:", error);
  process.exit(1);
});
