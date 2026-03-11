import { ethers } from "hardhat";

// Addresses from Phase 1 deployment
const ORACLE_ADDRESS = "0xaB3fc9ebdEa252634781075f1ca6618df8D98ae1";
const PYTH_ADDRESS = "0xA2aa501b19aff244D90cc15a4Cf739D2725B5729";
const GOLD_PRICE_ID = "0x765d2ba906dbc32f7024b9ceebe4c45f3bcc14fb47b49e1da53e4e80ea284cc9";
const HBAR_PRICE_ID = "0xc6815e2e23cfffab84e7a5fe6c75b23f0b2893a304e14d5b77a50ba227a2e87e";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "HBAR");

  // Redeploy SynthMinter with fixed Expiry
  console.log("\n1. Redeploying SynthMinter (with fixed HTS Expiry)...");
  const MinterFactory = await ethers.getContractFactory("SynthMinter");
  const minter = await MinterFactory.deploy({ gasLimit: 4_000_000 });
  await minter.waitForDeployment();
  const minterAddress = await minter.getAddress();
  console.log("   SynthMinter deployed to:", minterAddress);

  // Redeploy SynthVault pointing to new minter
  console.log("\n2. Redeploying SynthVault (pointing to new minter)...");
  const VaultFactory = await ethers.getContractFactory("SynthVault");
  const vault = await VaultFactory.deploy(
    ORACLE_ADDRESS,
    minterAddress,
    PYTH_ADDRESS,
    HBAR_PRICE_ID,
    GOLD_PRICE_ID,
    { gasLimit: 4_000_000 }
  );
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("   SynthVault deployed to:", vaultAddress);

  // Set vault in minter
  console.log("\n3. Setting vault in SynthMinter...");
  const setVaultTx = await minter.setVault(vaultAddress, { gasLimit: 1_000_000 });
  await setVaultTx.wait();
  console.log("   Vault set successfully");

  // Create sGOLD token
  console.log("\n4. Creating sGOLD synthetic asset (20 HBAR)...");
  const createTx = await minter.createSyntheticAsset("Synthetic Gold", "sGOLD", {
    value: ethers.parseEther("20"),
    gasLimit: 5_000_000,
  });
  const createReceipt = await createTx.wait();
  console.log("   Tx hash:", createReceipt!.hash);
  console.log("   Status:", createReceipt!.status);
  console.log("   Gas used:", createReceipt!.gasUsed.toString());
  console.log("   Logs count:", createReceipt!.logs.length);

  // Parse sGOLD token address from receipt
  let sGoldAddress = ethers.ZeroAddress;
  if (createReceipt && createReceipt.logs.length > 0) {
    for (const log of createReceipt.logs) {
      console.log("   Log from:", log.address, "data length:", log.data.length);
      if (log.data && log.data.length >= 66) {
        try {
          const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
            ["int64", "address"],
            log.data
          );
          if (decoded[1] !== ethers.ZeroAddress && decoded[0] === 22n) {
            sGoldAddress = decoded[1];
            console.log("   ** Found sGOLD token:", sGoldAddress);
            break;
          }
        } catch {}
      }
      // Check log.address for new token address
      const addr = log.address?.toLowerCase();
      if (
        addr &&
        addr !== "0x0000000000000000000000000000000000000167" &&
        addr !== minterAddress.toLowerCase()
      ) {
        sGoldAddress = ethers.getAddress(log.address);
        console.log("   ** Found sGOLD token from log address:", sGoldAddress);
      }
    }
  }

  if (sGoldAddress === ethers.ZeroAddress) {
    console.log("   Could not auto-detect sGOLD address.");
    console.log("   Check Hashscan for tx:", createReceipt!.hash);
    console.log("   Then run: npx hardhat console --network hedera_testnet");
    console.log("   > vault.setSynthToken('0x...')");
  } else {
    console.log("\n5. Setting sGOLD token in vault...");
    const setSynthTx = await vault.setSynthToken(sGoldAddress, { gasLimit: 1_000_000 });
    await setSynthTx.wait();
    console.log("   sGOLD set in vault");
  }

  // Fund minter
  console.log("\n6. Funding SynthMinter with 10 HBAR...");
  const fundTx = await deployer.sendTransaction({
    to: minterAddress,
    value: ethers.parseEther("10"),
    gasLimit: 100_000,
  });
  await fundTx.wait();
  console.log("   Funded");

  // Summary
  const finalBalance = ethers.formatEther(await ethers.provider.getBalance(deployer.address));
  console.log("\n========================================");
  console.log("       Deployment Summary (Final)");
  console.log("========================================");
  console.log("VolatilityOracle:", ORACLE_ADDRESS);
  console.log("SynthMinter:     ", minterAddress);
  console.log("SynthVault:      ", vaultAddress);
  console.log("sGOLD Token:     ", sGoldAddress);
  console.log("========================================");
  console.log("Remaining balance:", finalBalance, "HBAR");
  console.log("========================================");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
