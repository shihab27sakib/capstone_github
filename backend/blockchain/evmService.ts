import fs from 'fs';
import path from 'path';
import { ethers } from 'ethers';
import { Common, createCustomCommon, Mainnet, Hardfork } from '@ethereumjs/common';
import { createVM, runTx, type VM } from '@ethereumjs/vm';
import { createLegacyTx } from '@ethereumjs/tx';
import { createAddressFromString, createAccount, hexToBytes, bytesToHex } from '@ethereumjs/util';
import { compileDocumentVerificationContract, type CompiledContract } from './compiler.ts';

export interface ChainTxRecord {
  txHash: string;
  blockNumber: number;
  method: string;
  from: string;
  to: string;
  gasUsed: string;
  status: 'confirmed' | 'reverted';
  timestamp: string;
  certificateId?: string;
  details: string;
}

export interface OnChainVerifyResult {
  isValid: boolean;
  exists: boolean;
  isRevoked: boolean;
  issuer: string;
  issuedAt: number;
  revokedAt: number;
  storedHash: string;
}

export interface OnChainDocumentResult {
  certificateId: string;
  documentHash: string;
  issuer: string;
  issuedAt: number;
  exists: boolean;
  revoked: boolean;
  revokedAt: number;
  revocationReason: string;
}

interface JournalEntry {
  kind: 'deploy' | 'call';
  signerIndex: number;
  method: string;
  args: unknown[];
  txHash: string;
  blockNumber: number;
  gasUsed: string;
  timestamp: string;
  certificateId?: string;
  details: string;
}

interface ChainJournalFile {
  contractAddress: string;
  entries: JournalEntry[];
}

// Deterministic local Hardhat-compatible test accounts (used ONLY in embedded local EVM mode)
const LOCAL_DEV_PRIVATE_KEYS = [
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', // Account #0: Admin
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d', // Account #1: Institution 1
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a', // Account #2: Institution 2
  '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6', // Account #3: Institution 3
];

export class BlockchainUnavailableError extends Error {
  constructor(message = 'Blockchain node is currently unavailable') {
    super(message);
    this.name = 'BlockchainUnavailableError';
  }
}

export class BlockchainService {
  private artifact: CompiledContract | null = null;
  private mode: 'external-rpc' | 'embedded-evm' = 'embedded-evm';
  private initialized = false;

  // External RPC state
  private provider: ethers.JsonRpcProvider | null = null;
  private adminWallet: ethers.Wallet | null = null;
  private contractAddress = '';

  // Embedded EVM state
  private vm: VM | null = null;
  private common: Common | null = null;
  private iface: ethers.Interface | null = null;
  private blockNumber = 1;
  private nonces: Map<number, bigint> = new Map();
  private txHistory: ChainTxRecord[] = [];
  private journalPath = path.resolve(process.cwd(), 'backend', 'data', 'chain-journal.json');

  async init(): Promise<void> {
    if (this.initialized) return;

    this.artifact = compileDocumentVerificationContract();
    this.iface = new ethers.Interface(this.artifact.abi);

    const rpcUrl = process.env.BLOCKCHAIN_RPC_URL?.trim();
    const envContractAddress = process.env.CONTRACT_ADDRESS?.trim();
    const envPrivateKey = process.env.BLOCKCHAIN_PRIVATE_KEY?.trim();

    if (rpcUrl && envContractAddress && envPrivateKey) {
      this.mode = 'external-rpc';
      const chainId = Number(process.env.BLOCKCHAIN_CHAIN_ID || 31337);
      const fetchReq = new ethers.FetchRequest(rpcUrl);
      fetchReq.timeout = 4000;
      const staticNet = ethers.Network.from(chainId);
      this.provider = new ethers.JsonRpcProvider(fetchReq, staticNet, {
        staticNetwork: staticNet,
      });
      this.adminWallet = new ethers.Wallet(envPrivateKey, this.provider);
      this.contractAddress = envContractAddress;
      this.initialized = true;
      return;
    }

    // Embedded real EVM mode running compiled DocumentVerification.sol bytecode
    this.mode = 'embedded-evm';
    await this.initEmbeddedEvm();
    this.initialized = true;
  }

  private async initEmbeddedEvm(): Promise<void> {
    this.common = createCustomCommon(
      { chainId: 31337 },
      Mainnet,
      { hardfork: Hardfork.Paris }
    );
    this.vm = await createVM({ common: this.common });
    this.nonces.clear();
    this.txHistory = [];
    this.blockNumber = 1;

    // Fund local dev accounts with 10,000 ETH each in the EVM state manager
    for (let i = 0; i < LOCAL_DEV_PRIVATE_KEYS.length; i++) {
      const wallet = new ethers.Wallet(LOCAL_DEV_PRIVATE_KEYS[i]);
      const addr = createAddressFromString(wallet.address);
      const acct = createAccount({
        nonce: 0n,
        balance: 10_000n * 10n ** 18n,
      });
      await this.vm.stateManager.putAccount(addr, acct);
      this.nonces.set(i, 0n);
    }

    // Check if an existing chain journal exists so state survives restarts
    if (fs.existsSync(this.journalPath)) {
      try {
        const raw = fs.readFileSync(this.journalPath, 'utf8');
        const journal: ChainJournalFile = JSON.parse(raw);
        if (journal.entries && journal.entries.length > 0) {
          for (const entry of journal.entries) {
            if (entry.kind === 'deploy') {
              await this.executeVmDeploy(entry.signerIndex, false);
            } else if (entry.kind === 'call') {
              await this.executeVmCallTx(
                entry.signerIndex,
                entry.method,
                entry.args,
                false,
                entry.certificateId,
                entry.details,
                entry.timestamp
              );
            }
          }
          return;
        }
      } catch (err) {
        console.warn('[Blockchain] Failed to replay chain journal, deploying fresh contract:', err);
      }
    }

    // Fresh deployment of DocumentVerification.sol onto embedded EVM
    await this.executeVmDeploy(0, true);
  }

  private persistJournalEntry(entry: JournalEntry): void {
    const dir = path.dirname(this.journalPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    let journal: ChainJournalFile = { contractAddress: this.contractAddress, entries: [] };
    if (fs.existsSync(this.journalPath)) {
      try {
        journal = JSON.parse(fs.readFileSync(this.journalPath, 'utf8'));
      } catch {
        journal = { contractAddress: this.contractAddress, entries: [] };
      }
    }
    journal.contractAddress = this.contractAddress;
    journal.entries.push(entry);
    fs.writeFileSync(this.journalPath, JSON.stringify(journal, null, 2));
  }

  private async executeVmDeploy(signerIndex: number, persist: boolean): Promise<string> {
    if (!this.vm || !this.common || !this.artifact) {
      throw new BlockchainUnavailableError('Embedded EVM not initialized');
    }

    const privKeyHex = LOCAL_DEV_PRIVATE_KEYS[signerIndex] || LOCAL_DEV_PRIVATE_KEYS[0];
    const privKeyBytes = hexToBytes(privKeyHex as `0x${string}`);
    const wallet = new ethers.Wallet(privKeyHex);
    const senderAcct = await this.vm.stateManager.getAccount(createAddressFromString(wallet.address));
    const nonce = senderAcct ? senderAcct.nonce : 0n;

    const unsignedTx = createLegacyTx(
      {
        nonce,
        gasPrice: 20_000_000_000n,
        gasLimit: 5_000_000n,
        value: 0n,
        data: hexToBytes(this.artifact.bytecode as `0x${string}`),
      },
      { common: this.common }
    );
    const signedTx = unsignedTx.sign(privKeyBytes);
    const result = await runTx(this.vm, {
      tx: signedTx,
      skipHardForkValidation: true,
    });

    this.nonces.set(signerIndex, nonce + 1n);

    if (result.execResult.exceptionError || !result.createdAddress) {
      throw new Error(
        `Contract deployment reverted: ${result.execResult.exceptionError?.error || 'unknown error'}`
      );
    }

    this.contractAddress = ethers.getAddress(result.createdAddress.toString());
    const txHash = bytesToHex(signedTx.hash());
    const blockNum = this.blockNumber++;
    const nowIso = new Date().toISOString();

    this.txHistory.unshift({
      txHash,
      blockNumber: blockNum,
      method: 'deploy(DocumentVerification)',
      from: wallet.address,
      to: this.contractAddress,
      gasUsed: result.totalGasSpent.toString(),
      status: 'confirmed',
      timestamp: nowIso,
      details: `Deployed DocumentVerification.sol to ${this.contractAddress}`,
    });

    if (persist) {
      this.persistJournalEntry({
        kind: 'deploy',
        signerIndex,
        method: 'deploy',
        args: [],
        txHash,
        blockNumber: blockNum,
        gasUsed: result.totalGasSpent.toString(),
        timestamp: nowIso,
        details: `Deployed DocumentVerification.sol to ${this.contractAddress}`,
      });
    }

    return this.contractAddress;
  }

  private async executeVmCallTx(
    signerIndex: number,
    method: string,
    args: unknown[],
    persist: boolean,
    certificateId?: string,
    details?: string,
    overrideTimestamp?: string
  ): Promise<ChainTxRecord> {
    if (!this.vm || !this.common || !this.iface || !this.contractAddress) {
      throw new BlockchainUnavailableError('Embedded EVM contract not initialized');
    }

    const privKeyHex = LOCAL_DEV_PRIVATE_KEYS[signerIndex] || LOCAL_DEV_PRIVATE_KEYS[0];
    const privKeyBytes = hexToBytes(privKeyHex as `0x${string}`);
    const wallet = new ethers.Wallet(privKeyHex);
    const senderAcct = await this.vm.stateManager.getAccount(createAddressFromString(wallet.address));
    const nonce = senderAcct ? senderAcct.nonce : 0n;
    const calldata = this.iface.encodeFunctionData(method, args);

    const unsignedTx = createLegacyTx(
      {
        nonce,
        gasPrice: 20_000_000_000n,
        gasLimit: 3_000_000n,
        to: this.contractAddress as `0x${string}`,
        value: 0n,
        data: hexToBytes(calldata as `0x${string}`),
      },
      { common: this.common }
    );
    const signedTx = unsignedTx.sign(privKeyBytes);
    const result = await runTx(this.vm, {
      tx: signedTx,
      skipHardForkValidation: true,
    });

    this.nonces.set(signerIndex, nonce + 1n);

    if (result.execResult.exceptionError) {
      let revertReason: string = result.execResult.exceptionError.error;
      if (result.execResult.returnValue && result.execResult.returnValue.length > 4) {
        try {
          const decoded = this.iface.parseError(bytesToHex(result.execResult.returnValue));
          if (decoded) {
            revertReason = `${decoded.name}(${decoded.args.join(', ')})`;
          }
        } catch {
          try {
            const reasonHex = bytesToHex(result.execResult.returnValue);
            const reason = ethers.AbiCoder.defaultAbiCoder().decode(
              ['string'],
              '0x' + reasonHex.slice(10)
            );
            if (reason[0]) revertReason = String(reason[0]);
          } catch {
            // fallback to EVM error
          }
        }
      }
      throw new Error(`Smart contract reverted: ${revertReason}`);
    }

    const txHash = bytesToHex(signedTx.hash());
    const blockNum = this.blockNumber++;
    const nowIso = overrideTimestamp || new Date().toISOString();
    const record: ChainTxRecord = {
      txHash,
      blockNumber: blockNum,
      method,
      from: wallet.address,
      to: this.contractAddress,
      gasUsed: result.totalGasSpent.toString(),
      status: 'confirmed',
      timestamp: nowIso,
      certificateId,
      details: details || `${method} executed on-chain`,
    };

    this.txHistory.unshift(record);

    if (persist) {
      this.persistJournalEntry({
        kind: 'call',
        signerIndex,
        method,
        args,
        txHash,
        blockNumber: blockNum,
        gasUsed: result.totalGasSpent.toString(),
        timestamp: nowIso,
        certificateId,
        details: record.details,
      });
    }

    return record;
  }

  private async executeVmRead(method: string, args: unknown[]): Promise<ethers.Result> {
    if (!this.vm || !this.iface || !this.contractAddress) {
      throw new BlockchainUnavailableError('Embedded EVM contract not initialized');
    }

    const calldata = this.iface.encodeFunctionData(method, args);
    const callResult = await this.vm.evm.runCall({
      to: createAddressFromString(this.contractAddress),
      caller: createAddressFromString(this.getAdminAddress()),
      data: hexToBytes(calldata as `0x${string}`),
      isStatic: true,
    });

    if (callResult.execResult.exceptionError) {
      throw new BlockchainUnavailableError(
        `On-chain read failed: ${callResult.execResult.exceptionError.error}`
      );
    }

    const returnHex = bytesToHex(callResult.execResult.returnValue);
    return this.iface.decodeFunctionResult(method, returnHex);
  }

  private assertAvailable(): void {
    if (this.mode === 'embedded-evm' && (!this.vm || !this.contractAddress)) {
      throw new BlockchainUnavailableError('Blockchain EVM node is not initialized');
    }
    if (this.mode === 'external-rpc' && !this.provider) {
      throw new BlockchainUnavailableError('Blockchain RPC provider is unavailable');
    }
  }

  getMode(): 'external-rpc' | 'embedded-evm' {
    return this.mode;
  }

  getContractAddress(): string {
    return this.contractAddress;
  }

  getAbi(): any[] {
    return this.artifact?.abi || [];
  }

  getAdminAddress(): string {
    if (this.adminWallet) return this.adminWallet.address;
    return new ethers.Wallet(LOCAL_DEV_PRIVATE_KEYS[0]).address;
  }

  getLocalDevWalletAddress(index: number): string {
    const safeIdx = Math.abs(index) % LOCAL_DEV_PRIVATE_KEYS.length;
    return new ethers.Wallet(LOCAL_DEV_PRIVATE_KEYS[safeIdx]).address;
  }

  getChainId(): number {
    return this.mode === 'external-rpc' ? Number(process.env.BLOCKCHAIN_CHAIN_ID || 31337) : 31337;
  }

  getNetworkName(): string {
    return this.mode === 'external-rpc'
      ? process.env.BLOCKCHAIN_NETWORK_NAME || 'External EVM RPC'
      : 'Local Hardhat-Compatible EVM (Chain 31337)';
  }

  getTransactionHistory(): ChainTxRecord[] {
    return [...this.txHistory];
  }

  destroy(): void {
    if (this.provider) {
      this.provider.destroy();
      this.provider = null;
    }
  }

  async checkHealth(): Promise<{ available: boolean; network: string; contractAddress: string; chainId: number; blockNumber: number }> {
    await this.init();

    if (this.mode === 'external-rpc' && this.provider) {
      try {
        const net = await this.provider.getNetwork();
        const block = await this.provider.getBlockNumber();
        return {
          available: true,
          network: this.getNetworkName(),
          contractAddress: this.contractAddress,
          chainId: Number(net.chainId),
          blockNumber: block,
        };
      } catch {
        return {
          available: false,
          network: this.getNetworkName(),
          contractAddress: this.contractAddress,
          chainId: this.getChainId(),
          blockNumber: 0,
        };
      }
    }

    if (!this.vm || !this.contractAddress) {
      return {
        available: false,
        network: this.getNetworkName(),
        contractAddress: this.contractAddress,
        chainId: this.getChainId(),
        blockNumber: 0,
      };
    }

    return {
      available: true,
      network: this.getNetworkName(),
      contractAddress: this.contractAddress,
      chainId: 31337,
      blockNumber: this.blockNumber,
    };
  }

  async isAuthorizedIssuer(issuerAddress: string): Promise<boolean> {
    await this.init();
    this.assertAvailable();
    const normalized = ethers.getAddress(issuerAddress);

    if (this.mode === 'external-rpc' && this.provider && this.artifact) {
      try {
        const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.provider);
        return Boolean(await contract.isAuthorizedIssuer(normalized));
      } catch (err) {
        throw new BlockchainUnavailableError(
          `Unable to verify issuer authorization on-chain: ${(err as Error).message}`
        );
      }
    }

    const res = await this.executeVmRead('isAuthorizedIssuer', [normalized]);
    return Boolean(res[0]);
  }

  async registerIssuer(
    issuerAddress: string,
    institutionCode: string,
    institutionName: string
  ): Promise<ChainTxRecord> {
    await this.init();
    this.assertAvailable();

    const normalizedAddress = ethers.getAddress(issuerAddress);

    if (this.mode === 'external-rpc' && this.adminWallet && this.artifact) {
      const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.adminWallet);
      const tx = await contract.registerIssuer(normalizedAddress, institutionCode, institutionName);
      const receipt = await tx.wait();
      const record: ChainTxRecord = {
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        method: 'registerIssuer',
        from: this.adminWallet.address,
        to: this.contractAddress,
        gasUsed: receipt.gasUsed.toString(),
        status: 'confirmed',
        timestamp: new Date().toISOString(),
        details: `Authorized issuer ${institutionName} (${institutionCode})`,
      };
      this.txHistory.unshift(record);
      return record;
    }

    return this.executeVmCallTx(
      0,
      'registerIssuer',
      [normalizedAddress, institutionCode, institutionName],
      true,
      undefined,
      `Authorized issuer ${institutionName} (${institutionCode})`
    );
  }

  async removeIssuer(issuerAddress: string, institutionName: string): Promise<ChainTxRecord> {
    await this.init();
    this.assertAvailable();
    const normalizedAddress = ethers.getAddress(issuerAddress);

    if (this.mode === 'external-rpc' && this.adminWallet && this.artifact) {
      const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.adminWallet);
      const tx = await contract.removeIssuer(normalizedAddress);
      const receipt = await tx.wait();
      const record: ChainTxRecord = {
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        method: 'removeIssuer',
        from: this.adminWallet.address,
        to: this.contractAddress,
        gasUsed: receipt.gasUsed.toString(),
        status: 'confirmed',
        timestamp: new Date().toISOString(),
        details: `Removed authorization for ${institutionName}`,
      };
      this.txHistory.unshift(record);
      return record;
    }

    return this.executeVmCallTx(
      0,
      'removeIssuer',
      [normalizedAddress],
      true,
      undefined,
      `Removed authorization for ${institutionName}`
    );
  }

  async issueDocument(
    certificateId: string,
    documentHash: string,
    issuerAddress: string
  ): Promise<ChainTxRecord> {
    await this.init();
    this.assertAvailable();
    const normalizedIssuer = ethers.getAddress(issuerAddress);

    if (this.mode === 'external-rpc' && this.adminWallet && this.artifact) {
      const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.adminWallet);
      const tx = await contract.issueDocument(certificateId, documentHash, normalizedIssuer);
      const receipt = await tx.wait();
      if (!receipt || receipt.status !== 1) {
        throw new Error('Blockchain transaction failed confirmation');
      }
      const record: ChainTxRecord = {
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        method: 'issueDocument',
        from: this.adminWallet.address,
        to: this.contractAddress,
        gasUsed: receipt.gasUsed.toString(),
        status: 'confirmed',
        timestamp: new Date().toISOString(),
        certificateId,
        details: `Issued certificate ${certificateId} for ${normalizedIssuer}`,
      };
      this.txHistory.unshift(record);
      return record;
    }

    return this.executeVmCallTx(
      0,
      'issueDocument',
      [certificateId, documentHash, normalizedIssuer],
      true,
      certificateId,
      `Issued certificate ${certificateId} (SHA-256 ${documentHash.slice(0, 12)}...)`
    );
  }

  async recordExternalMetaMaskTx(
    txHash: string,
    certificateId: string,
    issuerAddress: string,
    method: 'issueDocument' | 'revokeDocument'
  ): Promise<ChainTxRecord> {
    await this.init();
    this.assertAvailable();

    if (this.mode === 'external-rpc' && this.provider) {
      const receipt = await this.provider.getTransactionReceipt(txHash);
      if (!receipt || receipt.status !== 1) {
        throw new Error('External transaction receipt not confirmed on-chain');
      }
      const record: ChainTxRecord = {
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        method,
        from: ethers.getAddress(issuerAddress),
        to: this.contractAddress,
        gasUsed: receipt.gasUsed.toString(),
        status: 'confirmed',
        timestamp: new Date().toISOString(),
        certificateId,
        details: `MetaMask ${method} confirmed for ${certificateId}`,
      };
      this.txHistory.unshift(record);
      return record;
    }

    throw new BlockchainUnavailableError(
      'External MetaMask transaction confirmation requires BLOCKCHAIN_RPC_URL pointing to your JSON-RPC network'
    );
  }

  async revokeDocument(certificateId: string, reason: string): Promise<ChainTxRecord> {
    await this.init();
    this.assertAvailable();

    if (this.mode === 'external-rpc' && this.adminWallet && this.artifact) {
      const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.adminWallet);
      const tx = await contract.revokeDocument(certificateId, reason || 'Revoked by authority');
      const receipt = await tx.wait();
      const record: ChainTxRecord = {
        txHash: receipt.hash,
        blockNumber: receipt.blockNumber,
        method: 'revokeDocument',
        from: this.adminWallet.address,
        to: this.contractAddress,
        gasUsed: receipt.gasUsed.toString(),
        status: 'confirmed',
        timestamp: new Date().toISOString(),
        certificateId,
        details: `Revoked ${certificateId}: ${reason || 'Revoked by authority'}`,
      };
      this.txHistory.unshift(record);
      return record;
    }

    return this.executeVmCallTx(
      0,
      'revokeDocument',
      [certificateId, reason || 'Revoked by authority'],
      true,
      certificateId,
      `Revoked ${certificateId}: ${reason || 'Revoked by authority'}`
    );
  }

  async verifyDocument(certificateId: string, documentHash: string): Promise<OnChainVerifyResult> {
    await this.init();
    this.assertAvailable();

    if (this.mode === 'external-rpc' && this.provider && this.artifact) {
      try {
        const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.provider);
        const res = await contract.verifyDocument(certificateId, documentHash);
        return {
          isValid: Boolean(res[0]),
          exists: Boolean(res[1]),
          isRevoked: Boolean(res[2]),
          issuer: String(res[3]),
          issuedAt: Number(res[4]),
          revokedAt: Number(res[5]),
          storedHash: String(res[6]),
        };
      } catch (err) {
        throw new BlockchainUnavailableError(
          `Unable to reach blockchain RPC for verification: ${(err as Error).message}`
        );
      }
    }

    const res = await this.executeVmRead('verifyDocument', [certificateId, documentHash]);
    return {
      isValid: Boolean(res[0]),
      exists: Boolean(res[1]),
      isRevoked: Boolean(res[2]),
      issuer: String(res[3]),
      issuedAt: Number(res[4]),
      revokedAt: Number(res[5]),
      storedHash: String(res[6]),
    };
  }

  async getDocument(certificateId: string): Promise<OnChainDocumentResult> {
    await this.init();
    this.assertAvailable();

    if (this.mode === 'external-rpc' && this.provider && this.artifact) {
      try {
        const contract = new ethers.Contract(this.contractAddress, this.artifact.abi, this.provider);
        const res = await contract.getDocument(certificateId);
        return {
          certificateId: String(res[0]),
          documentHash: String(res[1]),
          issuer: String(res[2]),
          issuedAt: Number(res[3]),
          exists: Boolean(res[4]),
          revoked: Boolean(res[5]),
          revokedAt: Number(res[6]),
          revocationReason: String(res[7]),
        };
      } catch (err) {
        throw new BlockchainUnavailableError(
          `Unable to reach blockchain RPC: ${(err as Error).message}`
        );
      }
    }

    const res = await this.executeVmRead('getDocument', [certificateId]);
    return {
      certificateId: String(res[0]),
      documentHash: String(res[1]),
      issuer: String(res[2]),
      issuedAt: Number(res[3]),
      exists: Boolean(res[4]),
      revoked: Boolean(res[5]),
      revokedAt: Number(res[6]),
      revocationReason: String(res[7]),
    };
  }
}

export const blockchainService = new BlockchainService();
