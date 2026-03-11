// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IVolatilityOracle {
    /// @notice Returns the current collateral ratio in basis points (13000, 15000, or 20000)
    function currentCollateralRatio() external view returns (uint256);

    /// @notice Returns the current annualized volatility in basis points
    function currentVolatility() external view returns (uint256);

    /// @notice Returns the latest price from the ring buffer
    function getLatestPrice() external view returns (int64);
}
