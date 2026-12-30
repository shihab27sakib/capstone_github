import type { Response } from 'express';
import bcrypt from 'bcryptjs';
import { ethers } from 'ethers';
import { storeService, sanitizeString } from '../services/storeService.ts';
import { signJwtToken, type AuthenticatedRequest } from '../middleware/auth.ts';
import { blockchainService } from '../blockchain/evmService.ts';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function registerInstitution(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const institutionName = sanitizeString(req.body?.institutionName);
    const institutionCode = sanitizeString(req.body?.institutionCode).toUpperCase();
    const email = sanitizeString(req.body?.email).toLowerCase();
    const address = sanitizeString(req.body?.address);
    const website = sanitizeString(req.body?.website);
    const registrarName = sanitizeString(req.body?.registrarName) || institutionName;
    const registrationDocReference = sanitizeString(req.body?.registrationDocReference);
    let walletAddress = sanitizeString(req.body?.walletAddress);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!institutionName || !institutionCode || !isValidEmail(email) || !address || password.length < 8) {
      res.status(400).json({
        error:
          'Institution name, unique code, valid email, physical address, and password (min 8 chars) are required.',
      });
      return;
    }

    // If user didn't connect MetaMask yet, assign a deterministic EVM address or require valid address if provided
    if (walletAddress) {
      if (!ethers.isAddress(walletAddress)) {
        res.status(400).json({ error: 'Invalid Ethereum wallet address format.' });
        return;
      }
      walletAddress = ethers.getAddress(walletAddress);
    } else {
      const all = await storeService.listInstitutions();
      walletAddress = blockchainService.getLocalDevWalletAddress((all.length % 3) + 1);
    }

    const existingUser = await storeService.findUserByEmail(email);
    if (existingUser) {
      res.status(409).json({ error: 'An account with this institutional email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await storeService.createUser({
      name: registrarName,
      email,
      passwordHash,
      role: 'institution',
    });

    const institution = await storeService.createInstitution({
      institutionName,
      institutionCode,
      email,
      address,
      website: website || undefined,
      registrarName,
      registrationDocReference:
        registrationDocReference || `ACCRED-${institutionCode}-${new Date().getFullYear()}`,
      walletAddress,
      ownerUserId: user.id,
      approvalStatus: 'pending',
      onChainAuthorized: false,
    });

    await storeService.updateUser(user.id, { institutionId: institution.id });

    await storeService.logActivity({
      userId: user.id,
      actorName: institution.institutionName,
      actorRole: 'institution',
      action: 'INSTITUTION_REGISTERED',
      details: `Submitted registration for ${institution.institutionName} (${institution.institutionCode}) awaiting admin approval`,
    });

    const token = signJwtToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: 'institution',
      institutionId: institution.id,
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        institutionId: institution.id,
        createdAt: user.createdAt,
      },
      institution,
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function listInstitutions(req: AuthenticatedRequest, res: Response): Promise<void> {
  const statusParam = sanitizeString(req.query?.status);
  const search = sanitizeString(req.query?.search);
  const status =
    statusParam === 'pending' || statusParam === 'approved' || statusParam === 'rejected'
      ? statusParam
      : undefined;

  const list = await storeService.listInstitutions({ status, search });
  res.json({ institutions: list });
}

export async function approveOrRejectInstitution(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const id = sanitizeString(req.params.id);
    const decision = sanitizeString(req.body?.status);
    const rejectionReason = sanitizeString(req.body?.rejectionReason);

    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision status must be "approved" or "rejected".' });
      return;
    }

    const institution = await storeService.findInstitutionById(id);
    if (!institution) {
      res.status(404).json({ error: 'Institution not found.' });
      return;
    }

    if (decision === 'approved') {
      // Authorize institution wallet on-chain in DocumentVerification.sol before marking approved
      const tx = await blockchainService.registerIssuer(
        institution.walletAddress,
        institution.institutionCode,
        institution.institutionName
      );

      const updated = await storeService.updateInstitution(institution.id, {
        approvalStatus: 'approved',
        onChainAuthorized: true,
        authorizationTxHash: tx.txHash,
        rejectionReason: undefined,
      });

      await storeService.logActivity({
        userId: req.user?.userId || 'admin',
        actorName: req.user?.name || 'Administrator',
        actorRole: 'admin',
        action: 'INSTITUTION_APPROVED',
        details: `Approved ${institution.institutionName} (${institution.institutionCode}) on-chain (tx: ${tx.txHash.slice(0, 14)}...)`,
      });

      res.json({ institution: updated, transaction: tx });
      return;
    }

    // Rejected
    let txHash = institution.authorizationTxHash;
    if (institution.onChainAuthorized) {
      const tx = await blockchainService.removeIssuer(
        institution.walletAddress,
        institution.institutionName
      );
      txHash = tx.txHash;
    }

    const updated = await storeService.updateInstitution(institution.id, {
      approvalStatus: 'rejected',
      onChainAuthorized: false,
      authorizationTxHash: txHash,
      rejectionReason: rejectionReason || 'Registration requirements not satisfied.',
    });

    await storeService.logActivity({
      userId: req.user?.userId || 'admin',
      actorName: req.user?.name || 'Administrator',
      actorRole: 'admin',
      action: 'INSTITUTION_REJECTED',
      details: `Rejected ${institution.institutionName}: ${rejectionReason || 'Requirements not satisfied'}`,
    });

    res.json({ institution: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function updateInstitutionWallet(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const walletAddress = sanitizeString(req.body?.walletAddress);
    if (!ethers.isAddress(walletAddress)) {
      res.status(400).json({ error: 'Invalid Ethereum wallet address.' });
      return;
    }

    const normalized = ethers.getAddress(walletAddress);
    const institution = req.user.institutionId
      ? await storeService.findInstitutionById(req.user.institutionId)
      : await storeService.findInstitutionByOwner(req.user.userId);

    if (!institution) {
      res.status(404).json({ error: 'Institution record not found.' });
      return;
    }

    let onChainAuthorized = institution.onChainAuthorized;
    let authorizationTxHash = institution.authorizationTxHash;

    // If institution is already approved, re-authorize the newly bound MetaMask wallet on-chain
    if (institution.approvalStatus === 'approved' && institution.walletAddress !== normalized) {
      const tx = await blockchainService.registerIssuer(
        normalized,
        institution.institutionCode,
        institution.institutionName
      );
      onChainAuthorized = true;
      authorizationTxHash = tx.txHash;
    }

    const updated = await storeService.updateInstitution(institution.id, {
      walletAddress: normalized,
      onChainAuthorized,
      authorizationTxHash,
    });

    await storeService.logActivity({
      userId: req.user.userId,
      actorName: institution.institutionName,
      actorRole: 'institution',
      action: 'WALLET_UPDATED',
      details: `Updated institution Ethereum wallet to ${normalized}`,
    });

    res.json({ institution: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}
