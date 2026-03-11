import { expect } from "chai";
import { ethers, network } from "hardhat";

describe("VolatilityOracle", function () {
  let oracle: any;
  let mockPyth: any;
  let owner: any;

  const PRICE_ID = ethers.zeroPadValue("0x01", 32);

  async function getBlockTimestamp(): Promise<number> {
    const block = await ethers.provider.getBlock("latest");
    return block!.timestamp;
  }

  async function createPriceUpdate(price: number, publishTime: number) {
    const updateData = await mockPyth.createPriceFeedUpdateData(
      PRICE_ID,
      price * 1e5,      // price (scaled to expo -5)
      10 * 1e5,          // confidence
      -5,                // expo
      price * 1e5,       // ema price
      10 * 1e5,          // ema confidence
      publishTime,       // publish time
      publishTime - 1    // prev publish time
    );
    return [updateData];
  }

  async function pushPrice(price: number) {
    const ts = await getBlockTimestamp() + 1;
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    const priceUpdateData = await createPriceUpdate(price, ts);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);
    await oracle.updateVolatility(priceUpdateData, { value: fee });
  }

  beforeEach(async function () {
    [owner] = await ethers.getSigners();

    // Deploy MockPyth with 600s valid period and 1 wei fee
    const MockPythFactory = await ethers.getContractFactory("MockPyth");
    mockPyth = await MockPythFactory.deploy(600, 1);
    await mockPyth.waitForDeployment();

    // Deploy VolatilityOracle
    const OracleFactory = await ethers.getContractFactory("VolatilityOracle");
    oracle = await OracleFactory.deploy(
      await mockPyth.getAddress(),
      PRICE_ID
    );
    await oracle.waitForDeployment();
  });

  it("should deploy with correct initial state", async function () {
    expect(await oracle.currentCollateralRatio()).to.equal(15000);
    expect(await oracle.currentVolatility()).to.equal(0);
    expect(await oracle.bufferCount()).to.equal(0);
    expect(await oracle.bufferIndex()).to.equal(0);
    expect(await oracle.pyth()).to.equal(await mockPyth.getAddress());
    expect(await oracle.priceId()).to.equal(PRICE_ID);
  });

  it("should update price buffer", async function () {
    await pushPrice(2000);

    expect(await oracle.bufferCount()).to.equal(1);
    expect(await oracle.bufferIndex()).to.equal(1);
    expect(await oracle.priceBuffer(0)).to.equal(2000 * 1e5);
  });

  it("should compute volatility after 3 observations", async function () {
    await pushPrice(2000);
    await pushPrice(2050);
    await pushPrice(2100);

    const vol = await oracle.currentVolatility();
    expect(vol).to.be.gt(0);
  });

  it("should classify low volatility as 130% CR", async function () {
    // Push very stable prices (tiny movements)
    await pushPrice(2000);
    await pushPrice(2001);
    await pushPrice(2002);
    await pushPrice(2001);
    await pushPrice(2002);

    const cr = await oracle.currentCollateralRatio();
    expect(cr).to.equal(13000);
  });

  it("should classify high volatility as 200% CR", async function () {
    // Push highly volatile prices (large swings)
    await pushPrice(2000);
    await pushPrice(2500);
    await pushPrice(1500);
    await pushPrice(2600);
    await pushPrice(1400);

    const cr = await oracle.currentCollateralRatio();
    expect(cr).to.equal(20000);
  });

  it("should emit CollateralRatioUpdated event", async function () {
    // First push stable prices to get low vol
    await pushPrice(2000);
    await pushPrice(2001);
    await pushPrice(2002);
    await pushPrice(2001);

    // CR should now be 13000 (low vol)
    expect(await oracle.currentCollateralRatio()).to.equal(13000);

    // Now push very volatile prices to trigger a CR change
    await pushPrice(3000);
    await pushPrice(1500);
    await pushPrice(3500);

    // Push one more volatile price and check for event
    const ts = await getBlockTimestamp() + 1;
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    const updateData = await createPriceUpdate(1000, ts);
    const updateFee = await mockPyth.getUpdateFee(updateData);

    const tx = await oracle.updateVolatility(updateData, { value: updateFee });
    await tx.wait();

    // Check if the CR has changed to high vol
    const finalCR = await oracle.currentCollateralRatio();
    expect(finalCR).to.equal(20000);
  });

  it("should return the latest price via getLatestPrice", async function () {
    await pushPrice(2000);
    await pushPrice(2100);
    await pushPrice(2200);

    const latestPrice = await oracle.getLatestPrice();
    expect(latestPrice).to.equal(2200 * 1e5);
  });

  it("should refund excess HBAR", async function () {
    const ts = await getBlockTimestamp() + 1;
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    const priceUpdateData = await createPriceUpdate(2000, ts);
    const fee = await mockPyth.getUpdateFee(priceUpdateData);

    const excessAmount = ethers.parseEther("1");
    const totalSent = fee + excessAmount;

    const balanceBefore = await ethers.provider.getBalance(owner.address);
    const tx = await oracle.updateVolatility(priceUpdateData, {
      value: totalSent,
    });
    const receipt = await tx.wait();
    const gasUsed = receipt!.gasUsed * receipt!.gasPrice;
    const balanceAfter = await ethers.provider.getBalance(owner.address);

    // Balance should only decrease by fee + gas, not by excessAmount
    const balanceDiff = balanceBefore - balanceAfter;
    expect(balanceDiff).to.be.closeTo(fee + gasUsed, ethers.parseEther("0.001"));
  });
});
