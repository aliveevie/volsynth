import { useState, useCallback } from "react";
import { ethers } from "ethers";
import {
  SYNTH_VAULT_ADDRESS,
  SYNTH_VAULT_ABI,
  SYNTH_MINTER_ADDRESS,
  SYNTH_TOKEN_ADDRESS,
  ERC20_ABI,
} from "../config/contracts";

const PUBLIC_RPC = "https://testnet.hashio.io/api";

interface Position {
  collateralAmount: bigint;
  synthMinted: bigint;
}

interface UseSynthVaultReturn {
  position: Position;
  loading: boolean;
  fetchPosition: (account: string) => Promise<void>;
  depositAndMint: (
    synthAmount: bigint,
    priceUpdateData: string[],
    value: bigint
  ) => Promise<void>;
  burnAndWithdraw: (
    synthAmount: bigint,
    priceUpdateData: string[],
    value: bigint
  ) => Promise<void>;
}

export function useSynthVault(
  signer: ethers.Signer | null,
  provider: ethers.BrowserProvider | null
): UseSynthVaultReturn {
  const [position, setPosition] = useState<Position>({
    collateralAmount: 0n,
    synthMinted: 0n,
  });
  const [loading, setLoading] = useState<boolean>(false);

  const fetchPosition = useCallback(
    async (account: string) => {
      try {
        setLoading(true);
        const readProvider = provider || new ethers.JsonRpcProvider(PUBLIC_RPC);
        const contract = new ethers.Contract(
          SYNTH_VAULT_ADDRESS,
          SYNTH_VAULT_ABI,
          readProvider
        );

        const pos = await contract.positions(account);
        setPosition({
          collateralAmount: pos.collateralAmount,
          synthMinted: pos.synthMinted,
        });
      } catch (error) {
        console.error("Failed to fetch position:", error);
      } finally {
        setLoading(false);
      }
    },
    [provider]
  );

  const depositAndMint = useCallback(
    async (synthAmount: bigint, priceUpdateData: string[], value: bigint) => {
      if (!signer) {
        throw new Error("Wallet not connected");
      }

      try {
        setLoading(true);
        const contract = new ethers.Contract(
          SYNTH_VAULT_ADDRESS,
          SYNTH_VAULT_ABI,
          signer
        );

        const tx = await contract.depositAndMint(synthAmount, priceUpdateData, {
          value,
          gasLimit: 3_000_000,
        });
        await tx.wait();

        const account = await signer.getAddress();
        await fetchPosition(account);
      } catch (error) {
        console.error("depositAndMint failed:", error);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [signer, fetchPosition]
  );

  const burnAndWithdraw = useCallback(
    async (synthAmount: bigint, priceUpdateData: string[], value: bigint) => {
      if (!signer) {
        throw new Error("Wallet not connected");
      }

      try {
        setLoading(true);

        // Step 1: Approve SynthMinter to spend user's sGOLD tokens
        // HTS tokens support ERC20 approve at their EVM address
        const sGoldToken = new ethers.Contract(
          SYNTH_TOKEN_ADDRESS,
          ERC20_ABI,
          signer
        );

        const userAddress = await signer.getAddress();
        const currentAllowance = await sGoldToken.allowance(
          userAddress,
          SYNTH_MINTER_ADDRESS
        );

        if (currentAllowance < synthAmount) {
          console.log("Approving SynthMinter to spend sGOLD...");
          const approveTx = await sGoldToken.approve(
            SYNTH_MINTER_ADDRESS,
            synthAmount,
            { gasLimit: 1_000_000 }
          );
          await approveTx.wait();
          console.log("Approval confirmed");
        }

        // Step 2: Call burnAndWithdraw on the vault
        const contract = new ethers.Contract(
          SYNTH_VAULT_ADDRESS,
          SYNTH_VAULT_ABI,
          signer
        );

        const tx = await contract.burnAndWithdraw(synthAmount, priceUpdateData, {
          value,
          gasLimit: 3_000_000,
        });
        await tx.wait();

        await fetchPosition(userAddress);
      } catch (error) {
        console.error("burnAndWithdraw failed:", error);
        throw error;
      } finally {
        setLoading(false);
      }
    },
    [signer, fetchPosition]
  );

  return { position, loading, fetchPosition, depositAndMint, burnAndWithdraw };
}
