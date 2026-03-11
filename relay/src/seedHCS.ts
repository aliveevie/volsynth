import {
  Client,
  TopicMessageSubmitTransaction,
  PrivateKey,
  AccountId,
} from "@hashgraph/sdk";
import { config } from "./config.js";

async function main(): Promise<void> {
  const rawKey = config.deployerPrivateKey.startsWith("0x")
    ? config.deployerPrivateKey.slice(2)
    : config.deployerPrivateKey;
  const operatorKey = PrivateKey.fromStringECDSA(rawKey);

  const evmAddress = `0x${operatorKey.publicKey.toEvmAddress()}`;
  const resp = await fetch(
    `https://testnet.mirrornode.hedera.com/api/v1/accounts/${evmAddress}`
  );
  const data = await resp.json() as { account?: string };
  if (!data.account) {
    console.error("Could not resolve account ID");
    process.exit(1);
  }

  const client = Client.forTestnet();
  client.setOperator(AccountId.fromString(data.account), operatorKey);

  const topicId = config.hcsTopicId;
  console.log(`Seeding HCS topic ${topicId} with sample audit messages...`);

  const messages = [
    {
      event: "CR_UPDATE",
      timestamp: Date.now(),
      old_cr: "15000",
      new_cr: "13000",
      volatility_bps: "540",
      block: 32560001,
    },
    {
      event: "POSITION_OPENED",
      timestamp: Date.now(),
      account: "0x6af6094987084b58925ad13105f0c906a134657f",
      collateral: "150.0",
      synth_amount: "0.01",
      block: 32560050,
    },
    {
      event: "CR_UPDATE",
      timestamp: Date.now(),
      old_cr: "13000",
      new_cr: "15000",
      volatility_bps: "1820",
      block: 32560100,
    },
    {
      event: "POSITION_OPENED",
      timestamp: Date.now(),
      account: "0x1234567890abcdef1234567890abcdef12345678",
      collateral: "500.0",
      synth_amount: "0.05",
      block: 32560200,
    },
    {
      event: "CR_UPDATE",
      timestamp: Date.now(),
      old_cr: "15000",
      new_cr: "20000",
      volatility_bps: "4500",
      block: 32560300,
    },
  ];

  for (let i = 0; i < messages.length; i++) {
    const msg = JSON.stringify(messages[i]);
    console.log(`  [${i + 1}/${messages.length}] Submitting: ${messages[i].event}`);

    const tx = new TopicMessageSubmitTransaction()
      .setTopicId(topicId)
      .setMessage(msg);

    const txResponse = await tx.execute(client);
    const receipt = await txResponse.getReceipt(client);
    console.log(`    -> Status: ${receipt.status} | Seq: ${receipt.topicSequenceNumber}`);
  }

  console.log("\nDone! Messages should appear in the HCS Audit Feed within ~15 seconds.");
  console.log(`Hashscan: https://hashscan.io/testnet/topic/${topicId}`);

  client.close();
}

main().catch((error) => {
  console.error("Failed to seed HCS:", error);
  process.exit(1);
});
