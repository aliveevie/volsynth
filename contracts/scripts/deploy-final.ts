import { ethers } from "hardhat";

// Correct Pyth Hermes price feed IDs
const GOLD_PRICE_ID = "0x765d2ba906dbc32ca17cc11f5310a89e9ee1f6420508c63861f2f8ba4ee34bb2"; // XAU/USD
const HBAR_PRICE_ID = "0x3728e591097635310e6341af53db8b7ee42da9b3a8d918f9463ce9cca886dfbd"; // HBAR/USD
const PYTH_ADDRESS = "0xA2aa501b19aff244D90cc15a4Cf739D2725B5729";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "HBAR");

  // 1. Deploy VolatilityOracle with correct gold price ID
  console.log("\n1. Deploying VolatilityOracle...");
  const OracleFactory = await ethers.getContractFactory("VolatilityOracle");
  const oracle = await OracleFactory.deploy(PYTH_ADDRESS, GOLD_PRICE_ID, { gasLimit: 4_000_000 });
  await oracle.waitForDeployment();
  const oracleAddress = await oracle.getAddress();
  console.log("   VolatilityOracle:", oracleAddress);

  // 2. Deploy SynthMinter
  console.log("\n2. Deploying SynthMinter...");
  const MinterFactory = await ethers.getContractFactory("SynthMinter");
  const minter = await MinterFactory.deploy({ gasLimit: 4_000_000 });
  await minter.waitForDeployment();
  const minterAddress = await minter.getAddress();
  console.log("   SynthMinter:", minterAddress);

  // 3. Deploy SynthVault with correct price IDs
  console.log("\n3. Deploying SynthVault...");
  const VaultFactory = await ethers.getContractFactory("SynthVault");
  const vault = await VaultFactory.deploy(
    oracleAddress, minterAddress, PYTH_ADDRESS,
    HBAR_PRICE_ID, GOLD_PRICE_ID,
    { gasLimit: 4_000_000 }
  );
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("   SynthVault:", vaultAddress);

  // 4. Set vault in minter
  console.log("\n4. Setting vault in minter...");
  await (await minter.setVault(vaultAddress, { gasLimit: 1_000_000 })).wait();
  console.log("   Done");

  // 5. Create sGOLD token
  console.log("\n5. Creating sGOLD token (20 HBAR)...");
  const createTx = await minter.createSyntheticAsset("Synthetic Gold", "sGOLD", {
    value: ethers.parseEther("20"),
    gasLimit: 5_000_000,
  });
  const createReceipt = await createTx.wait();
  console.log("   Tx:", createReceipt!.hash);
  console.log("   Status:", createReceipt!.status);

  // Get token address from mirror node
  console.log("   Fetching token address from mirror node...");
  await new Promise(resolve => setTimeout(resolve, 5000)); // wait for mirror node sync
  const mirrorResp = await fetch(`https://testnet.mirrornode.hedera.com/api/v1/contracts/results/${createReceipt!.hash}`);
  const mirrorData: any = await mirrorResp.json();
  let sGoldAddress = ethers.ZeroAddress;
  if (mirrorData.call_result) {
    try {
      const decoded = ethers.AbiCoder.defaultAbiCoder().decode(["address"], mirrorData.call_result);
      sGoldAddress = decoded[0];
    } catch {}
  }
  console.log("   sGOLD Token:", sGoldAddress);

  // Get Hedera token ID
  if (sGoldAddress !== ethers.ZeroAddress) {
    const entityId = parseInt(sGoldAddress.slice(-8), 16);
    console.log("   Hedera Token ID: 0.0." + entityId);

    // 6. Set synth token in vault
    console.log("\n6. Setting sGOLD in vault...");
    await (await vault.setSynthToken(sGoldAddress, { gasLimit: 1_000_000 })).wait();
    console.log("   Done");
  }

  // 7. Fund minter
  console.log("\n7. Funding SynthMinter with 10 HBAR...");
  await (await deployer.sendTransaction({ to: minterAddress, value: ethers.parseEther("10"), gasLimit: 100_000 })).wait();
  console.log("   Done");

  // Summary
  const finalBalance = ethers.formatEther(await ethers.provider.getBalance(deployer.address));
  console.log("\n" + "=".repeat(55));
  console.log("  FINAL DEPLOYMENT SUMMARY");
  console.log("=".repeat(55));
  console.log("VolatilityOracle:", oracleAddress);
  console.log("SynthMinter:     ", minterAddress);
  console.log("SynthVault:      ", vaultAddress);
  console.log("sGOLD Token:     ", sGoldAddress);
  console.log("=".repeat(55));
  console.log("XAU/USD Price ID:", GOLD_PRICE_ID);
  console.log("HBAR/USD Price ID:", HBAR_PRICE_ID);
  console.log("Pyth Contract:   ", PYTH_ADDRESS);
  console.log("=".repeat(55));
  console.log("Remaining HBAR:  ", finalBalance);
  console.log("=".repeat(55));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
