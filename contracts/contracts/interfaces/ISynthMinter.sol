// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface ISynthMinter {
    /// @notice Mints synthetic tokens to a recipient
    /// @param to The address to receive the tokens
    /// @param token The synthetic token address
    /// @param amount The amount to mint
    function mint(address to, address token, uint256 amount) external;

    /// @notice Burns synthetic tokens from a holder
    /// @param from The address to burn tokens from
    /// @param token The synthetic token address
    /// @param amount The amount to burn
    function burn(address from, address token, uint256 amount) external;

    /// @notice Creates a new HTS synthetic asset
    /// @param name The token name
    /// @param symbol The token symbol
    /// @return The address of the newly created token
    function createSyntheticAsset(string memory name, string memory symbol) external payable returns (address);

    /// @notice Associates the caller with a token
    /// @param token The token address to associate with
    function associateWithToken(address token) external;

    /// @notice Sets the vault address authorized to mint/burn
    /// @param vault The vault contract address
    function setVault(address vault) external;
}
