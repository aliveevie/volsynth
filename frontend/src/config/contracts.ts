export const VOLATILITY_ORACLE_ADDRESS = "0xAB39e429aB25695B610865A406b59B35F9a2bFB5";
export const SYNTH_VAULT_ADDRESS = "0xc6d620DE4ae2aea152578F6Fb2589ada06f8Fc57";
export const SYNTH_MINTER_ADDRESS = "0x4305BEA4a34Ce24E2503DdE347A5614bA9557f1A";
export const SYNTH_TOKEN_ADDRESS = "0x00000000000000000000000000000000007c4C24";
export const HCS_TOPIC_ID = "0.0.8147799";
export const PYTH_CONTRACT_ADDRESS = "0xA2aa501b19aff244D90cc15a4Cf739D2725B5729";

export const VOLATILITY_ORACLE_ABI = [
  "function currentCollateralRatio() view returns (uint256)",
  "function currentVolatility() view returns (uint256)",
  "function getLatestPrice() view returns (int64)",
  "function updateVolatility(bytes[] calldata priceUpdateData) payable",
  "event CollateralRatioUpdated(uint256 oldRatio, uint256 newRatio, uint256 volatility)",
];

export const SYNTH_VAULT_ABI = [
  "function positions(address) view returns (uint256 collateralAmount, uint256 synthMinted)",
  "function depositAndMint(uint256 synthAmount, bytes[] calldata priceUpdateData) payable",
  "function burnAndWithdraw(uint256 synthAmount, bytes[] calldata priceUpdateData) payable",
  "function isLiquidatable(address account) view returns (bool)",
  "function synthToken() view returns (address)",
];

export const SYNTH_MINTER_ABI = [
  "function associateWithToken(address token)",
];

// HTS tokens support ERC20 interface — used for approve before burn
export const ERC20_ABI = [
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
];
