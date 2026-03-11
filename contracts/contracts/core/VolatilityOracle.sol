// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@pythnetwork/pyth-sdk-solidity/IPyth.sol";
import "@pythnetwork/pyth-sdk-solidity/PythStructs.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "../interfaces/IVolatilityOracle.sol";

/// @title VolatilityOracle
/// @notice Computes annualized volatility from Pyth price feeds and adjusts collateral ratios accordingly
contract VolatilityOracle is IVolatilityOracle, Ownable {
    IPyth public pyth;
    bytes32 public priceId;

    int64[20] public priceBuffer;
    uint256 public bufferIndex;
    uint256 public bufferCount;

    uint256 public currentCollateralRatio = 15000;
    uint256 public currentVolatility;

    uint256 public constant CR_LOW_VOL = 13000;
    uint256 public constant CR_MED_VOL = 15000;
    uint256 public constant CR_HIGH_VOL = 20000;

    // Volatility thresholds in basis points
    uint256 private constant LOW_VOL_THRESHOLD = 1500;   // 15% annualized
    uint256 private constant HIGH_VOL_THRESHOLD = 4000;  // 40% annualized

    event CollateralRatioUpdated(
        uint256 oldCR,
        uint256 newCR,
        uint256 volatility,
        uint256 timestamp
    );

    constructor(address _pyth, bytes32 _priceId) Ownable(msg.sender) {
        pyth = IPyth(_pyth);
        priceId = _priceId;
    }

    /// @notice Updates the price buffer and recomputes volatility
    /// @param priceUpdateData Pyth price update data
    function updateVolatility(bytes[] calldata priceUpdateData) external payable {
        uint256 fee = pyth.getUpdateFee(priceUpdateData);
        pyth.updatePriceFeeds{value: fee}(priceUpdateData);

        PythStructs.Price memory price = pyth.getPrice(priceId);

        // Push price to ring buffer
        priceBuffer[bufferIndex] = price.price;
        bufferIndex = (bufferIndex + 1) % 20;
        if (bufferCount < 20) {
            bufferCount++;
        }

        // Compute volatility if we have at least 3 observations
        if (bufferCount >= 3) {
            uint256 vol = _computeVolatility();
            currentVolatility = vol;

            // Classify volatility and update CR
            uint256 oldCR = currentCollateralRatio;
            uint256 newCR;

            if (vol < LOW_VOL_THRESHOLD) {
                newCR = CR_LOW_VOL;
            } else if (vol > HIGH_VOL_THRESHOLD) {
                newCR = CR_HIGH_VOL;
            } else {
                newCR = CR_MED_VOL;
            }

            if (newCR != oldCR) {
                currentCollateralRatio = newCR;
                emit CollateralRatioUpdated(oldCR, newCR, vol, block.timestamp);
            }
        }

        // Refund excess ETH/HBAR
        if (msg.value > fee) {
            (bool success, ) = payable(msg.sender).call{value: msg.value - fee}("");
            require(success, "Refund failed");
        }
    }

    /// @notice Computes annualized volatility from the price buffer
    /// @return Annualized volatility in basis points
    function _computeVolatility() internal view returns (uint256) {
        uint256 count = bufferCount < 20 ? bufferCount : 20;
        if (count < 3) return 0;

        uint256 numReturns = count - 1;

        // Calculate percentage returns scaled by 1e8
        int256[] memory returns_ = new int256[](numReturns);

        for (uint256 i = 0; i < numReturns; i++) {
            uint256 olderIdx;
            uint256 newerIdx;

            if (bufferCount <= 20) {
                olderIdx = i;
                newerIdx = i + 1;
            } else {
                olderIdx = (bufferIndex + i) % 20;
                newerIdx = (bufferIndex + i + 1) % 20;
            }

            int256 oldPrice = int256(priceBuffer[olderIdx]);
            int256 newPrice = int256(priceBuffer[newerIdx]);

            if (oldPrice == 0) continue;

            // Return = (newPrice - oldPrice) / oldPrice * 1e8
            returns_[i] = ((newPrice - oldPrice) * 1e8) / oldPrice;
        }

        // Compute mean of returns
        int256 sumReturns = 0;
        for (uint256 i = 0; i < numReturns; i++) {
            sumReturns += returns_[i];
        }
        int256 meanReturn = sumReturns / int256(numReturns);

        // Compute variance (sum of squared deviations / count)
        uint256 sumSquaredDeviations = 0;
        for (uint256 i = 0; i < numReturns; i++) {
            int256 deviation = returns_[i] - meanReturn;
            sumSquaredDeviations += uint256(deviation * deviation);
        }
        uint256 variance = sumSquaredDeviations / numReturns;

        // Standard deviation
        uint256 stdDev = _sqrt(variance);

        // Annualize: multiply by sqrt(365) ~= 19, then convert to basis points
        // stdDev is scaled by 1e8, so divide by 1e8 and multiply by 10000 for basis points
        // = stdDev * 19 * 10000 / 1e8 = stdDev * 19 / 10000
        uint256 annualizedVol = (stdDev * 19 * 10000) / 1e8;

        return annualizedVol;
    }

    /// @notice Babylonian square root
    function _sqrt(uint256 x) internal pure returns (uint256) {
        if (x == 0) return 0;
        uint256 z = (x + 1) / 2;
        uint256 y = x;
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
        return y;
    }

    /// @notice Returns the latest price from the ring buffer
    function getLatestPrice() external view returns (int64) {
        require(bufferCount > 0, "No price data");
        return priceBuffer[(bufferIndex + 19) % 20];
    }

    receive() external payable {}
}
