import { expect } from "chai";
import { ethers, network } from "hardhat";

describe("SynthVault", function () {
  let vault: any;
  let oracle: any;
  let mockMinter: any;
  let mockPyth: any;
  let owner: any;
  let user: any;
  let liquidator: any;

  const HBAR_PRICE_ID = ethers.zeroPadValue("0x02", 32);
  const GOLD_PRICE_ID = ethers.zeroPadValue("0x03", 32);
  let synthTokenAddress: string;

  async function getBlockTimestamp(): Promise<number> {
    const block = await ethers.provider.getBlock("latest");
    return block!.timestamp;
  }

  async function createPriceUpdateForFeed(
    priceId: string,
    price: number,
    publishTime: number
  ) {
    return mockPyth.createPriceFeedUpdateData(
      priceId,
      Math.round(price * 1e8),  // price scaled to expo -8
      Math.round(10 * 1e8),     // confidence
      -8,                        // expo
      Math.round(price * 1e8),  // ema price
      Math.round(10 * 1e8),     // ema confidence
      publishTime,
      publishTime - 1
    );
  }

  async function createDualPriceUpdate(
    hbarPrice: number,
    goldPrice: number,
  ) {
    const ts = await getBlockTimestamp() + 1;
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    const hbarUpdate = await createPriceUpdateForFeed(HBAR_PRICE_ID, hbarPrice, ts);
    const goldUpdate = await createPriceUpdateForFeed(GOLD_PRICE_ID, goldPrice, ts);
    return [hbarUpdate, goldUpdate];
  }

  async function seedOracleWithStablePrices() {
    // Seed the oracle with stable gold prices so CR = 13000 (low vol)
    for (let i = 0; i < 5; i++) {
      const ts = await getBlockTimestamp() + 1;
      await network.provider.send("evm_setNextBlockTimestamp", [ts]);
      const price = 2000 + i; // tiny variation
      const updateData = await mockPyth.createPriceFeedUpdateData(
        GOLD_PRICE_ID,
        Math.round(price * 1e8),
        Math.round(10 * 1e8),
        -8,
        Math.round(2000 * 1e8),
        Math.round(10 * 1e8),
        ts,
        ts - 1
      );
      const fee = await mockPyth.getUpdateFee([updateData]);
      await oracle.updateVolatility([updateData], { value: fee });
    }
  }

  beforeEach(async function () {
    [owner, user, liquidator] = await ethers.getSigners();

    // Deploy MockPyth with 600s valid period
    const MockPythFactory = await ethers.getContractFactory("MockPyth");
    mockPyth = await MockPythFactory.deploy(600, 1);
    await mockPyth.waitForDeployment();

    // Deploy VolatilityOracle with gold price ID
    const OracleFactory = await ethers.getContractFactory("VolatilityOracle");
    oracle = await OracleFactory.deploy(
      await mockPyth.getAddress(),
      GOLD_PRICE_ID
    );
    await oracle.waitForDeployment();

    // Deploy MockSynthMinter
    const MockMinterFactory = await ethers.getContractFactory("MockSynthMinter");
    mockMinter = await MockMinterFactory.deploy();
    await mockMinter.waitForDeployment();

    // Deploy SynthVault
    const VaultFactory = await ethers.getContractFactory("SynthVault");
    vault = await VaultFactory.deploy(
      await oracle.getAddress(),
      await mockMinter.getAddress(),
      await mockPyth.getAddress(),
      HBAR_PRICE_ID,
      GOLD_PRICE_ID
    );
    await vault.waitForDeployment();

    // Setup: set vault in minter, create synth token
    await mockMinter.setVault(await vault.getAddress());
    synthTokenAddress = await mockMinter.createSyntheticAsset.staticCall(
      "Synthetic Gold",
      "sGOLD"
    );
    await mockMinter.createSyntheticAsset("Synthetic Gold", "sGOLD");
    await vault.setSynthToken(synthTokenAddress);

    // Seed oracle with stable prices
    await seedOracleWithStablePrices();
  });

  it("should deposit and mint", async function () {
    const synthAmount = ethers.parseUnits("1", 8); // 1 sGOLD with 8 decimals
    // HBAR = $0.05, Gold = $2000
    const priceUpdateData = await createDualPriceUpdate(0.05, 2000);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);

    // Sending generous collateral
    const collateralValue = ethers.parseEther("100");

    await expect(
      vault.connect(user).depositAndMint(synthAmount, priceUpdateData, {
        value: collateralValue + fee,
      })
    ).to.emit(vault, "PositionOpened");

    const position = await vault.positions(user.address);
    expect(position.collateralAmount).to.equal(collateralValue);
    expect(position.synthMinted).to.equal(synthAmount);

    // Check mock minter tracked the mint
    const balance = await mockMinter.balances(user.address, synthTokenAddress);
    expect(balance).to.equal(synthAmount);
  });

  it("should burn and withdraw", async function () {
    const synthAmount = ethers.parseUnits("1", 8);

    // Deposit first
    const priceUpdateData = await createDualPriceUpdate(0.05, 2000);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);
    const collateralValue = ethers.parseEther("100");

    await vault.connect(user).depositAndMint(synthAmount, priceUpdateData, {
      value: collateralValue + fee,
    });

    // Now burn and withdraw
    const withdrawPriceData = await createDualPriceUpdate(0.05, 2000);
    const withdrawFee = await mockPyth.getUpdateFee(withdrawPriceData);

    await expect(
      vault
        .connect(user)
        .burnAndWithdraw(synthAmount, withdrawPriceData, { value: withdrawFee })
    ).to.emit(vault, "PositionClosed");

    const position = await vault.positions(user.address);
    expect(position.collateralAmount).to.equal(0);
    expect(position.synthMinted).to.equal(0);

    // Check mock minter tracked the burn
    const balance = await mockMinter.balances(user.address, synthTokenAddress);
    expect(balance).to.equal(0);
  });

  it("should detect liquidatable positions", async function () {
    const synthAmount = ethers.parseUnits("1", 8);

    // Deposit with HBAR=$0.05, Gold=$2000
    const priceUpdateData = await createDualPriceUpdate(0.05, 2000);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);
    // Use minimal collateral (just above required) to make liquidation possible
    // required = (1e8 * goldNorm * 13000) / (hbarNorm * 10000)
    // With these prices: ~5.2e11 wei, so use 6e11
    const collateralValue = BigInt("6000000000000"); // 6e12 wei - barely overcollateralized

    await vault.connect(user).depositAndMint(synthAmount, priceUpdateData, {
      value: collateralValue + fee,
    });

    // Position should not be liquidatable initially
    expect(await vault.isLiquidatable(user.address)).to.be.false;

    // Simulate HBAR price crash: HBAR=$0.001, Gold stays $2000
    // New required = ~2.6e13 >> 6e11 collateral → liquidatable
    const crashPriceData = await createDualPriceUpdate(0.001, 2000);
    const crashFee = await mockPyth.getUpdateFee(crashPriceData);

    // Update pyth prices
    await mockPyth.updatePriceFeeds(crashPriceData, { value: crashFee });

    // Now check liquidatability
    expect(await vault.isLiquidatable(user.address)).to.be.true;
  });

  it("should liquidate underwater positions", async function () {
    const synthAmount = ethers.parseUnits("1", 8);

    // Deposit with HBAR=$0.05, Gold=$2000
    const priceUpdateData = await createDualPriceUpdate(0.05, 2000);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);
    // Use minimal collateral so position becomes liquidatable on price crash
    const collateralValue = BigInt("6000000000000"); // 6e12 wei

    await vault.connect(user).depositAndMint(synthAmount, priceUpdateData, {
      value: collateralValue + fee,
    });

    // Crash HBAR price - position now undercollateralized
    const crashPriceData = await createDualPriceUpdate(0.001, 2000);
    const crashFee = await mockPyth.getUpdateFee(crashPriceData);

    await expect(
      vault
        .connect(liquidator)
        .liquidate(user.address, crashPriceData, { value: crashFee })
    ).to.emit(vault, "PositionLiquidated");

    // Position should be cleared
    const position = await vault.positions(user.address);
    expect(position.collateralAmount).to.equal(0);
    expect(position.synthMinted).to.equal(0);
  });

  it("should not liquidate healthy positions", async function () {
    const synthAmount = ethers.parseUnits("1", 8);

    const priceUpdateData = await createDualPriceUpdate(0.05, 2000);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);
    const collateralValue = ethers.parseEther("100");

    await vault.connect(user).depositAndMint(synthAmount, priceUpdateData, {
      value: collateralValue + fee,
    });

    // Try to liquidate with same prices (should fail)
    const samePriceData = await createDualPriceUpdate(0.05, 2000);
    const sameFee = await mockPyth.getUpdateFee(samePriceData);

    await expect(
      vault
        .connect(liquidator)
        .liquidate(user.address, samePriceData, { value: sameFee })
    ).to.be.revertedWith("SynthVault: position not liquidatable");
  });
});
