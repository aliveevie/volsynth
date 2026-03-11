// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import "./IHederaTokenService.sol";
import "./HederaResponseCodes.sol";

abstract contract HederaTokenService {
    address constant HTS_PRECOMPILE = address(0x167);

    function createFungibleToken(
        IHederaTokenService.HederaToken memory token,
        int64 initialTotalSupply,
        int32 decimals
    ) internal returns (int64 responseCode, address tokenAddress) {
        (bool success, bytes memory result) = HTS_PRECOMPILE.call{value: msg.value}(
            abi.encodeWithSelector(
                IHederaTokenService.createFungibleToken.selector,
                token,
                initialTotalSupply,
                decimals
            )
        );
        require(success, "HTS: createFungibleToken call failed");
        (responseCode, tokenAddress) = abi.decode(result, (int64, address));
    }

    function mintToken(
        address token,
        int64 amount,
        bytes[] memory metadata
    ) internal returns (int64 responseCode, int64 newTotalSupply, int64[] memory serialNumbers) {
        (bool success, bytes memory result) = HTS_PRECOMPILE.call(
            abi.encodeWithSelector(
                IHederaTokenService.mintToken.selector,
                token,
                amount,
                metadata
            )
        );
        require(success, "HTS: mintToken call failed");
        (responseCode, newTotalSupply, serialNumbers) = abi.decode(result, (int64, int64, int64[]));
    }

    function burnToken(
        address token,
        int64 amount,
        int64[] memory serialNumbers
    ) internal returns (int64 responseCode, int64 newTotalSupply) {
        (bool success, bytes memory result) = HTS_PRECOMPILE.call(
            abi.encodeWithSelector(
                IHederaTokenService.burnToken.selector,
                token,
                amount,
                serialNumbers
            )
        );
        require(success, "HTS: burnToken call failed");
        (responseCode, newTotalSupply) = abi.decode(result, (int64, int64));
    }

    function transferToken(
        address token,
        address sender,
        address recipient,
        int64 amount
    ) internal returns (int64 responseCode) {
        (bool success, bytes memory result) = HTS_PRECOMPILE.call(
            abi.encodeWithSelector(
                IHederaTokenService.transferToken.selector,
                token,
                sender,
                recipient,
                amount
            )
        );
        require(success, "HTS: transferToken call failed");
        (responseCode) = abi.decode(result, (int64));
    }

    function associateToken(
        address account,
        address token
    ) internal returns (int64 responseCode) {
        (bool success, bytes memory result) = HTS_PRECOMPILE.call(
            abi.encodeWithSelector(
                IHederaTokenService.associateToken.selector,
                account,
                token
            )
        );
        require(success, "HTS: associateToken call failed");
        (responseCode) = abi.decode(result, (int64));
    }
}
