import { ethers } from "hardhat";

const ORACLE_ADDRESS = process.env.ORACLE_ADDRESS || "";
const GOLD_PRICE_ID = "0x765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2";

const HERMES_URL = `https://hermes.pyth.network/v2/updates/price/latest?ids%5B%5D=${GOLD_PRICE_ID}`;

async function fetchPriceUpdate(): Promise<string[]> {
  const response = await fetch(HERMES_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch price update: ${response.statusText}`);
  }
  const data: any = await response.json();
  const binaryData: string[] = data.binary.data;
  return binaryData.map((hex: string) => "0x" + hex);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (!ORACLE_ADDRESS) {
    console.error("Error: Set ORACLE_ADDRESS environment variable");
    process.exit(1);
  }

  const [signer] = await ethers.getSigners();
  console.log("Seeding oracle with account:", signer.address);

  const oracle = await ethers.getContractAt("VolatilityOracle", ORACLE_ADDRESS);

  const NUM_UPDATES = 5;
  const DELAY_BETWEEN_UPDATES_MS = 6000;

  for (let i = 0; i < NUM_UPDATES; i++) {
    console.log(`\nUpdate ${i + 1}/${NUM_UPDATES}:`);

    try {
      const priceUpdateData = await fetchPriceUpdate();
      console.log("  Fetched price update from Hermes");

      const pythAddr = await oracle.pyth();
      const pyth = await ethers.getContractAt("IPyth", pythAddr);
      const fee = await pyth.getUpdateFee(priceUpdateData);
      console.log("  Update fee:", ethers.formatEther(fee), "HBAR");

      const tx = await oracle.updateVolatility(priceUpdateData, {
        value: fee + ethers.parseEther("0.01"),
        gasLimit: 2_000_000,
      });
      const receipt = await tx.wait();
      console.log("  Tx:", receipt!.hash);

      const bufferCount = await oracle.bufferCount();
      const latestPrice = bufferCount > 0n ? await oracle.getLatestPrice() : 0n;
      const currentVol = await oracle.currentVolatility();
      const currentCR = await oracle.currentCollateralRatio();

      console.log("  Buffer count:", bufferCount.toString());
      console.log("  Latest price:", latestPrice.toString());
      console.log("  Volatility:", currentVol.toString(), "bps");
      console.log("  Collateral ratio:", currentCR.toString(), "bps");
    } catch (error: any) {
      console.error("  Error:", error.message || error);
    }

    if (i < NUM_UPDATES - 1) {
      console.log(`  Waiting ${DELAY_BETWEEN_UPDATES_MS / 1000}s...`);
      await delay(DELAY_BETWEEN_UPDATES_MS);
    }
  }

  console.log("\n========================================");
  console.log("Oracle Seeding Complete");
  console.log("========================================");
  const finalVol = await oracle.currentVolatility();
  const finalCR = await oracle.currentCollateralRatio();
  const finalCount = await oracle.bufferCount();
  console.log("Total observations:", finalCount.toString());
  console.log("Final volatility:", finalVol.toString(), "bps");
  console.log("Final CR:", finalCR.toString(), "bps", `(${Number(finalCR) / 100}%)`);
  console.log("========================================");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
