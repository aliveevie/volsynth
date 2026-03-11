// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "../hedera/HederaTokenService.sol";
import "../hedera/IHederaTokenService.sol";
import "../hedera/HederaResponseCodes.sol";
import "../hedera/KeyHelper.sol";
import "../interfaces/ISynthMinter.sol";

/// @title SynthMinter
/// @notice Manages creation, minting, and burning of HTS-based synthetic tokens on Hedera
contract SynthMinter is ISynthMinter, HederaTokenService, Ownable, KeyHelper {
    address public vault;
    mapping(address => bool) public isSynthToken;

    modifier onlyVault() {
        require(msg.sender == vault, "SynthMinter: caller is not the vault");
        _;
    }

    constructor() Ownable(msg.sender) {}

    /// @notice Sets the vault contract address
    /// @param _vault The vault contract address
    function setVault(address _vault) external onlyOwner {
        require(_vault != address(0), "SynthMinter: zero address");
        vault = _vault;
    }

    /// @notice Creates a new HTS fungible synthetic asset
    /// @param name The token name
    /// @param symbol The token symbol
    /// @return tokenAddress The address of the newly created token
    function createSyntheticAsset(
        string memory name,
        string memory symbol
    ) external payable onlyOwner returns (address tokenAddress) {
        // Create supply key so this contract can mint/burn
        IHederaTokenService.TokenKey[] memory keys = new IHederaTokenService.TokenKey[](1);
        keys[0] = getSingleKey(
            KeyType.SUPPLY,
            KeyValueType.CONTRACT_ID,
            address(this)
        );

        // Set expiry with auto-renew (required by HTS)
        IHederaTokenService.Expiry memory expiry = IHederaTokenService.Expiry(
            0,              // no fixed expiration
            address(this),  // auto-renew account = treasury
            8000000         // auto-renew period in seconds (~92 days)
        );

        IHederaTokenService.HederaToken memory token = IHederaTokenService.HederaToken(
            name,
            symbol,
            address(this),              // treasury
            "VolSynth Synthetic Asset",  // memo
            false,                       // tokenSupplyType: INFINITE
            0,                           // maxSupply (unused for INFINITE)
            false,                       // freezeDefault
            keys,
            expiry
        );

        // Create fungible token with 0 initial supply, 8 decimals
        (int64 responseCode, address createdToken) = createFungibleToken(
            token,
            0,  // initial supply
            8   // decimals
        );
        require(
            responseCode == HederaResponseCodes.SUCCESS,
            "SynthMinter: token creation failed"
        );

        isSynthToken[createdToken] = true;
        tokenAddress = createdToken;
    }

    /// @notice Mints synthetic tokens and transfers them to the recipient
    /// @param to The address to receive the minted tokens
    /// @param token The synthetic token address
    /// @param amount The amount to mint
    function mint(address to, address token, uint256 amount) external onlyVault {
        require(isSynthToken[token], "SynthMinter: not a synth token");

        // Mint new tokens to treasury (this contract)
        (int64 mintResponse, , ) = mintToken(
            token,
            int64(int256(amount)),
            new bytes[](0)
        );
        require(
            mintResponse == HederaResponseCodes.SUCCESS,
            "SynthMinter: mint failed"
        );

        // Transfer minted tokens from treasury to recipient
        int64 transferResponse = transferToken(
            token,
            address(this),
            to,
            int64(int256(amount))
        );
        require(
            transferResponse == HederaResponseCodes.SUCCESS,
            "SynthMinter: transfer failed"
        );
    }

    /// @notice Burns synthetic tokens by transferring them back and burning
    /// @param from The address to burn tokens from
    /// @param token The synthetic token address
    /// @param amount The amount to burn
    function burn(address from, address token, uint256 amount) external onlyVault {
        require(isSynthToken[token], "SynthMinter: not a synth token");

        // Transfer tokens from holder back to treasury
        int64 transferResponse = transferToken(
            token,
            from,
            address(this),
            int64(int256(amount))
        );
        require(
            transferResponse == HederaResponseCodes.SUCCESS,
            "SynthMinter: transfer back failed"
        );

        // Burn the tokens
        (int64 burnResponse, ) = burnToken(
            token,
            int64(int256(amount)),
            new int64[](0)
        );
        require(
            burnResponse == HederaResponseCodes.SUCCESS,
            "SynthMinter: burn failed"
        );
    }

    /// @notice Associates the caller with a token (required on Hedera before receiving tokens)
    /// @param token The token address to associate with
    function associateWithToken(address token) external {
        int64 responseCode = associateToken(msg.sender, token);
        require(
            responseCode == HederaResponseCodes.SUCCESS ||
            responseCode == int64(int32(HederaResponseCodes.TOKEN_ALREADY_ASSOCIATED_TO_ACCOUNT)),
            "SynthMinter: token association failed"
        );
    }

    /// @notice Receive HBAR for HTS fees
    receive() external payable {}
}
