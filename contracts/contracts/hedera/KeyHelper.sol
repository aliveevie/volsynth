// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.24;

import "./IHederaTokenService.sol";

contract KeyHelper {
    // Key type bit flags
    uint256 constant ADMIN_KEY = 1;
    uint256 constant KYC_KEY = 2;
    uint256 constant FREEZE_KEY = 4;
    uint256 constant WIPE_KEY = 8;
    uint256 constant SUPPLY_KEY = 16;
    uint256 constant FEE_SCHEDULE_KEY = 32;
    uint256 constant PAUSE_KEY = 64;

    enum KeyType {
        ADMIN,
        KYC,
        FREEZE,
        WIPE,
        SUPPLY,
        FEE_SCHEDULE,
        PAUSE
    }

    enum KeyValueType {
        INHERIT_ACCOUNT_KEY,
        CONTRACT_ID,
        ED25519,
        SECP256K1,
        DELEGATABLE_CONTRACT_ID
    }

    function _keyTypeBit(KeyType keyType) internal pure returns (uint256) {
        if (keyType == KeyType.ADMIN) return ADMIN_KEY;
        if (keyType == KeyType.KYC) return KYC_KEY;
        if (keyType == KeyType.FREEZE) return FREEZE_KEY;
        if (keyType == KeyType.WIPE) return WIPE_KEY;
        if (keyType == KeyType.SUPPLY) return SUPPLY_KEY;
        if (keyType == KeyType.FEE_SCHEDULE) return FEE_SCHEDULE_KEY;
        if (keyType == KeyType.PAUSE) return PAUSE_KEY;
        revert("Invalid key type");
    }

    function getSingleKey(
        KeyType keyType,
        KeyValueType keyValueType,
        address value
    ) internal pure returns (IHederaTokenService.TokenKey memory) {
        IHederaTokenService.TokenKey memory key;
        key.keyType = _keyTypeBit(keyType);

        if (keyValueType == KeyValueType.CONTRACT_ID) {
            key.keyValue.contractId = value;
        } else if (keyValueType == KeyValueType.DELEGATABLE_CONTRACT_ID) {
            key.keyValue.delegatableContractId = value;
        }

        return key;
    }
}
