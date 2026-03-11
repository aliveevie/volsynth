// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@pythnetwork/pyth-sdk-solidity/IPyth.sol";
import "@pythnetwork/pyth-sdk-solidity/PythStructs.sol";
import "../interfaces/IVolatilityOracle.sol";
import "../interfaces/ISynthMinter.sol";

/// @title SynthVault
/// @notice Manages collateralized positions for minting synthetic assets with volatility-adaptive ratios
contract SynthVault is ReentrancyGuard, Ownable {
    struct Position {
        uint256 collateralAmount;
        uint256 synthMinted;
    }

    IVolatilityOracle public oracle;
    ISynthMinter public minter;
    IPyth public pyth;

    bytes32 public collateralPriceId; // HBAR/USD
    bytes32 public synthPriceId;      // XAU/USD

    address public synthToken;

    mapping(address => Position) public positions;

    uint256 public constant LIQUIDATION_BONUS = 500; // 5% in basis points
    uint256 public constant PRICE_PRECISION = 1e18;

    event PositionOpened(
        address indexed user,
        uint256 collateralAmount,
        uint256 synthAmount
    );

    event PositionClosed(
        address indexed user,
        uint256 collateralReturned,
        uint256 synthAmount
    );

    event PositionLiquidated(
        address indexed user,
        address indexed liquidator,
        uint256 collateralAmount,
        uint256 synthDebt
    );

    constructor(
        address _oracle,
        address _minter,
        address _pyth,
        bytes32 _collateralPriceId,
        bytes32 _synthPriceId
    ) Ownable(msg.sender) {
        oracle = IVolatilityOracle(_oracle);
        minter = ISynthMinter(_minter);
        pyth = IPyth(_pyth);
        collateralPriceId = _collateralPriceId;
        synthPriceId = _synthPriceId;
    }

    /// @notice Sets the synthetic token address
    /// @param _synthToken The synthetic token contract address
    function setSynthToken(address _synthToken) external onlyOwner {
        require(_synthToken != address(0), "SynthVault: zero address");
        synthToken = _synthToken;
    }

    /// @notice Deposits HBAR collateral and mints synthetic tokens
    /// @param synthAmount The amount of synthetic tokens to mint
    /// @param priceUpdateData Pyth price update data for both feeds
    function depositAndMint(
        uint256 synthAmount,
        bytes[] calldata priceUpdateData
    ) external payable nonReentrant {
        require(synthToken != address(0), "SynthVault: synth token not set");
        require(synthAmount > 0, "SynthVault: zero synth amount");

        // Update prices
        uint256 pythFee = pyth.getUpdateFee(priceUpdateData);
        pyth.updatePriceFeeds{value: pythFee}(priceUpdateData);

        // Get prices
        PythStructs.Price memory hbarPrice = pyth.getPrice(collateralPriceId);
        PythStructs.Price memory goldPrice = pyth.getPrice(synthPriceId);

        // Normalize prices to 18 decimals
        uint256 hbarPriceNorm = _normalizePrice(hbarPrice);
        uint256 goldPriceNorm = _normalizePrice(goldPrice);

        // Get current collateral ratio from oracle
        uint256 cr = oracle.currentCollateralRatio();

        // Calculate required collateral in HBAR
        // requiredCollateral (in HBAR wei) = (synthAmount * goldPrice * cr) / (hbarPrice * 10000)
        uint256 requiredCollateral = (synthAmount * goldPriceNorm * cr) /
            (hbarPriceNorm * 10000);

        uint256 collateralSent = msg.value - pythFee;
        require(
            collateralSent >= requiredCollateral,
            "SynthVault: insufficient collateral"
        );

        // Update position
        positions[msg.sender].collateralAmount += collateralSent;
        positions[msg.sender].synthMinted += synthAmount;

        // Mint synthetic tokens
        minter.mint(msg.sender, synthToken, synthAmount);

        emit PositionOpened(msg.sender, collateralSent, synthAmount);
    }

    /// @notice Burns synthetic tokens and withdraws proportional collateral
    /// @param synthAmount The amount of synthetic tokens to burn
    /// @param priceUpdateData Pyth price update data
    function burnAndWithdraw(
        uint256 synthAmount,
        bytes[] calldata priceUpdateData
    ) external payable nonReentrant {
        Position storage pos = positions[msg.sender];
        require(
            pos.synthMinted >= synthAmount,
            "SynthVault: insufficient synth balance"
        );
        require(synthAmount > 0, "SynthVault: zero synth amount");

        // Update prices
        uint256 pythFee = pyth.getUpdateFee(priceUpdateData);
        pyth.updatePriceFeeds{value: pythFee}(priceUpdateData);

        // Calculate proportional collateral to return
        uint256 collateralToReturn = (pos.collateralAmount * synthAmount) /
            pos.synthMinted;

        // Update position
        pos.collateralAmount -= collateralToReturn;
        pos.synthMinted -= synthAmount;

        // Burn synthetic tokens
        minter.burn(msg.sender, synthToken, synthAmount);

        // Return collateral
        payable(msg.sender).transfer(collateralToReturn);

        emit PositionClosed(msg.sender, collateralToReturn, synthAmount);
    }

    /// @notice Checks if a position is liquidatable based on current prices
    /// @param user The address of the position holder
    /// @return True if the position is undercollateralized
    function isLiquidatable(address user) public view returns (bool) {
        Position memory pos = positions[user];
        if (pos.synthMinted == 0) return false;

        // Use unsafe (cached) price for view function
        PythStructs.Price memory hbarPrice = pyth.getPriceUnsafe(
            collateralPriceId
        );
        PythStructs.Price memory goldPrice = pyth.getPriceUnsafe(synthPriceId);

        uint256 hbarPriceNorm = _normalizePrice(hbarPrice);
        uint256 goldPriceNorm = _normalizePrice(goldPrice);

        uint256 cr = oracle.currentCollateralRatio();

        uint256 requiredCollateral = (pos.synthMinted *
            goldPriceNorm *
            cr) / (hbarPriceNorm * 10000);

        return pos.collateralAmount < requiredCollateral;
    }

    /// @notice Liquidates an undercollateralized position
    /// @param user The address of the position holder to liquidate
    /// @param priceUpdateData Pyth price update data
    function liquidate(
        address user,
        bytes[] calldata priceUpdateData
    ) external payable nonReentrant {
        // Update prices first
        uint256 pythFee = pyth.getUpdateFee(priceUpdateData);
        pyth.updatePriceFeeds{value: pythFee}(priceUpdateData);

        // Check liquidatability after price update
        require(isLiquidatable(user), "SynthVault: position not liquidatable");

        Position storage pos = positions[user];
        uint256 collateral = pos.collateralAmount;
        uint256 synthDebt = pos.synthMinted;

        // Calculate liquidation bonus
        uint256 bonus = (collateral * LIQUIDATION_BONUS) / 10000;

        // Clear position
        pos.collateralAmount = 0;
        pos.synthMinted = 0;

        // Burn the synthetic debt
        minter.burn(user, synthToken, synthDebt);

        // Liquidator gets the bonus
        payable(msg.sender).transfer(bonus);

        // User gets the remaining collateral
        payable(user).transfer(collateral - bonus);

        emit PositionLiquidated(user, msg.sender, collateral, synthDebt);
    }

    /// @notice Normalizes a Pyth price to 18 decimal representation
    /// @param price The Pyth price struct
    /// @return The normalized price with 18 decimals
    function _normalizePrice(
        PythStructs.Price memory price
    ) internal pure returns (uint256) {
        require(price.price > 0, "SynthVault: invalid price");
        uint256 absPrice = uint256(int256(price.price));

        if (price.expo < 0) {
            uint32 absExpo = uint32(int32(-price.expo));
            if (18 >= absExpo) {
                return absPrice * 10 ** (18 - absExpo);
            } else {
                return absPrice / 10 ** (absExpo - 18);
            }
        } else {
            uint32 posExpo = uint32(int32(price.expo));
            return absPrice * 10 ** (18 + posExpo);
        }
    }

    /// @notice Receive HBAR
    receive() external payable {}
}
