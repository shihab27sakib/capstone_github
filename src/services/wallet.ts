import { ethers } from 'ethers';

declare global {
  interface Window {
    ethereum?: {
      isMetaMask?: boolean;
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}

export interface WalletConnectionResult {
  address: string;
  chainId: number;
  networkName: string;
}

export function isMetaMaskAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.ethereum);
}

export async function connectMetaMaskWallet(): Promise<WalletConnectionResult> {
  if (!window.ethereum) {
    throw new Error(
      'MetaMask browser extension was not detected. Install MetaMask or enter an Ethereum address manually.'
    );
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  const accounts = (await provider.send('eth_requestAccounts', [])) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error('No Ethereum account selected in MetaMask.');
  }

  const network = await provider.getNetwork();
  return {
    address: ethers.getAddress(accounts[0]),
    chainId: Number(network.chainId),
    networkName: network.name === 'unknown' ? `Chain ${network.chainId}` : network.name,
  };
}
