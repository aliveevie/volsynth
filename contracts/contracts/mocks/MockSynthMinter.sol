// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "../interfaces/ISynthMinter.sol";

/// @title MockSynthMinter
/// @notice A mock implementation of ISynthMinter for testing without Hedera Token Service
contract MockSynthMinter is ISynthMinter {
    mapping(address => mapping(address => uint256)) public balances;
    address public vault;
    uint256 public totalMinted;
    uint256 public totalBurned;

    /// @notice Sets the vault address
    function setVault(address _vault) external {
        vault = _vault;
    }

    /// @notice Creates a synthetic asset and returns a deterministic address
    function createSyntheticAsset(
        string memory name,
        string memory symbol
    ) external payable returns (address) {
        address tokenAddress = address(
            uint160(
                uint256(keccak256(abi.encodePacked(name, symbol)))
            )
        );
        return tokenAddress;
    }

    /// @notice Mints synthetic tokens (mock: updates internal balance tracking)
    function mint(address to, address token, uint256 amount) external {
        balances[to][token] += amount;
        totalMinted += amount;
    }

    /// @notice Burns synthetic tokens (mock: updates internal balance tracking)
    function burn(address from, address token, uint256 amount) external {
        require(balances[from][token] >= amount, "MockSynthMinter: insufficient balance");
        balances[from][token] -= amount;
        totalBurned += amount;
    }

    /// @notice No-op for mock
    function associateWithToken(address) external {}

    receive() external payable {}
}
