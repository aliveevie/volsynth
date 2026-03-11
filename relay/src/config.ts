import dotenv from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../../.env") });

export const config = {
  hederaAccountId: process.env.HEDERA_ACCOUNT_ID || "",
  hederaPrivateKey: process.env.HEDERA_PRIVATE_KEY || "",
  hcsTopicId: process.env.HCS_TOPIC_ID || "",
  rpcUrl:
    process.env.HEDERA_TESTNET_RPC || "https://testnet.hashio.io/api",
  deployerPrivateKey: process.env.DEPLOYER_PRIVATE_KEY || "",
};

export const ORACLE_ADDRESS = process.env.ORACLE_ADDRESS || "";
export const VAULT_ADDRESS = process.env.VAULT_ADDRESS || "";

export const VolatilityOracleABI = [
  "event CollateralRatioUpdated(uint256 oldRatio, uint256 newRatio, uint256 volatilityBps, uint256 timestamp)",
];

export const SynthVaultABI = [
  "event PositionOpened(address indexed user, uint256 collateral, uint256 synthAmount)",
  "event PositionClosed(address indexed user, uint256 collateral, uint256 synthAmount)",
  "event PositionLiquidated(address indexed user, address indexed liquidator, uint256 collateral, uint256 synthDebt)",
];
