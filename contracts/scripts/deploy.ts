import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log(
    "Account balance:",
    ethers.formatEther(await ethers.provider.getBalance(deployer.address)),
    "HBAR"
  );

  // Pyth contract address on Hedera Testnet
  const pythAddress = "0xA2aa501b19aff244D90cc15a4Cf739D2725B5729";

  // Pyth price feed IDs
  const goldPriceId =
    "0x765d2ba906dbc32f7024b9ceebe4c45f3bcc14fb47b49e1da53e4e80ea284cc9"; // XAU/USD
  const hbarPriceId =
    "0xc6815e2e23cfffab84e7a5fe6c75b23f0b2893a304e14d5b77a50ba227a2e87e"; // HBAR/USD

  // 1. Deploy VolatilityOracle
  console.log("\n1. Deploying VolatilityOracle...");
  const OracleFactory = await ethers.getContractFactory("VolatilityOracle");
  const oracle = await OracleFactory.deploy(pythAddress, goldPriceId, {
    gasLimit: 4_000_000,
  });
  await oracle.waitForDeployment();
  const oracleAddress = await oracle.getAddress();
  console.log("   VolatilityOracle deployed to:", oracleAddress);

  // 2. Deploy SynthMinter
  console.log("\n2. Deploying SynthMinter...");
  const MinterFactory = await ethers.getContractFactory("SynthMinter");
  const minter = await MinterFactory.deploy({ gasLimit: 4_000_000 });
  await minter.waitForDeployment();
  const minterAddress = await minter.getAddress();
  console.log("   SynthMinter deployed to:", minterAddress);

  // 3. Deploy SynthVault
  console.log("\n3. Deploying SynthVault...");
  const VaultFactory = await ethers.getContractFactory("SynthVault");
  const vault = await VaultFactory.deploy(
    oracleAddress,
    minterAddress,
    pythAddress,
    hbarPriceId,
    goldPriceId,
    { gasLimit: 4_000_000 }
  );
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();
  console.log("   SynthVault deployed to:", vaultAddress);

  // 4. Set vault in minter
  console.log("\n4. Setting vault in SynthMinter...");
  const setVaultTx = await minter.setVault(vaultAddress, {
    gasLimit: 1_000_000,
  });
  await setVaultTx.wait();
  console.log("   Vault set successfully");

  // 5. Create sGOLD synthetic asset via HTS precompile
  console.log("\n5. Creating sGOLD synthetic asset...");
  console.log("   Sending 20 HBAR for HTS token creation fee...");
  const createTx = await minter.createSyntheticAsset(
    "Synthetic Gold",
    "sGOLD",
    {
      value: ethers.parseEther("20"),
      gasLimit: 4_000_000,
    }
  );
  const createReceipt = await createTx.wait();
  console.log("   Token creation tx hash:", createReceipt!.hash);

  // Parse the sGOLD token address from the HTS precompile response
  // The createFungibleToken returns (responseCode, tokenAddress)
  // We look for the ResponseCode event or parse return data from logs
  let sGoldAddress = ethers.ZeroAddress;

  if (createReceipt && createReceipt.logs.length > 0) {
    console.log("   Found", createReceipt.logs.length, "logs in receipt");
    for (const log of createReceipt.logs) {
      // HTS precompile at 0x167 emits events with token addresses
      // Look for any log that contains a valid non-zero address
      const logAddress = log.address?.toLowerCase();
      if (log.data && log.data.length >= 66) {
        try {
          // Try to decode as (int64 responseCode, address tokenAddress)
          const decoded = ethers.AbiCoder.defaultAbiCoder().decode(
            ["int64", "address"],
            log.data
          );
          if (
            decoded[1] !== ethers.ZeroAddress &&
            decoded[0] === 22n // SUCCESS = 22
          ) {
            sGoldAddress = decoded[1];
            console.log("   Found token address from log data:", sGoldAddress);
            break;
          }
        } catch {
          // Try simpler parsing — just look for address-like data
        }
      }
      // Also check if the log itself is from a newly created token
      if (
        logAddress &&
        logAddress !== "0x0000000000000000000000000000000000000167" &&
        logAddress !== minterAddress.toLowerCase() &&
        logAddress !== ethers.ZeroAddress.toLowerCase()
      ) {
        sGoldAddress = ethers.getAddress(log.address);
      }
    }
  }

  // If we still don't have it, try reading contract state
  if (sGoldAddress === ethers.ZeroAddress) {
    console.log(
      "   Warning: Could not parse token address from logs."
    );
    console.log(
      "   You may need to check Hashscan for the token address and set it manually."
    );
    console.log("   Tx hash:", createReceipt!.hash);
  }

  console.log("   sGOLD token address:", sGoldAddress);

  // 6. Set synth token in vault (only if we have a valid address)
  if (sGoldAddress !== ethers.ZeroAddress) {
    console.log("\n6. Setting sGOLD token in vault...");
    const setSynthTx = await vault.setSynthToken(sGoldAddress, {
      gasLimit: 1_000_000,
    });
    await setSynthTx.wait();
    console.log("   Synth token set successfully");
  } else {
    console.log(
      "\n6. SKIPPED: Set sGOLD token manually after finding the address on Hashscan"
    );
  }

  // 7. Fund SynthMinter with 10 HBAR for HTS operations
  console.log("\n7. Funding SynthMinter with 10 HBAR...");
  const fundTx = await deployer.sendTransaction({
    to: minterAddress,
    value: ethers.parseEther("10"),
    gasLimit: 100_000,
  });
  await fundTx.wait();
  console.log("   SynthMinter funded successfully");

  // Summary
  const finalBalance = ethers.formatEther(
    await ethers.provider.getBalance(deployer.address)
  );
  console.log("\n========================================");
  console.log("       Deployment Summary");
  console.log("========================================");
  console.log("VolatilityOracle:", oracleAddress);
  console.log("SynthMinter:     ", minterAddress);
  console.log("SynthVault:      ", vaultAddress);
  console.log("sGOLD Token:     ", sGoldAddress);
  console.log("========================================");
  console.log("Pyth (Testnet):  ", pythAddress);
  console.log("Gold Price ID:   ", goldPriceId);
  console.log("HBAR Price ID:   ", hbarPriceId);
  console.log("========================================");
  console.log("Remaining balance:", finalBalance, "HBAR");
  console.log("========================================");
  console.log("\nUpdate your .env and frontend/src/config/contracts.ts with these addresses!");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
