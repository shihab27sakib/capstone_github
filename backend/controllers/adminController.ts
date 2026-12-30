import type { Response } from 'express';
import { storeService, sanitizeString } from '../services/storeService.ts';
import { type AuthenticatedRequest } from '../middleware/auth.ts';
import { blockchainService } from '../blockchain/evmService.ts';

export async function getAdminDashboard(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [users, institutions, certificates, logs, chainHealth] = await Promise.all([
    storeService.listUsers(),
    storeService.listInstitutions(),
    storeService.listCertificates(),
    storeService.listActivityLogs(30),
    blockchainService.checkHealth(),
  ]);

  const approvedInstitutions = institutions.filter((i) => i.approvalStatus === 'approved').length;
  const pendingInstitutions = institutions.filter((i) => i.approvalStatus === 'pending').length;
  const revokedCertificates = certificates.filter((c) => c.status === 'revoked').length;
  const totalVerifications = certificates.reduce((sum, c) => sum + (c.verificationCount || 0), 0);

  res.json({
    stats: {
      totalUsers: users.length,
      totalInstitutions: institutions.length,
      approvedInstitutions,
      pendingInstitutions,
      totalCertificates: certificates.length,
      activeCertificates: certificates.length - revokedCertificates,
      revokedCertificates,
      totalVerifications,
    },
    recentCertificates: certificates.slice(0, 8),
    recentTransactions: blockchainService.getTransactionHistory().slice(0, 12),
    activityLogs: logs,
    blockchain: chainHealth,
  });
}

export async function listUsersAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  const search = sanitizeString(req.query?.search);
  const roleParam = sanitizeString(req.query?.role);
  const role =
    roleParam === 'admin' || roleParam === 'institution' || roleParam === 'student'
      ? roleParam
      : undefined;

  const users = await storeService.listUsers({ role, search });
  res.json({ users });
}

export async function updateUserStatusAdmin(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const id = sanitizeString(req.params.id);
  const status = sanitizeString(req.body?.status);

  if (status !== 'active' && status !== 'suspended') {
    res.status(400).json({ error: 'Status must be "active" or "suspended".' });
    return;
  }

  const target = await storeService.findUserById(id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (target.role === 'admin') {
    res.status(403).json({ error: 'Administrator accounts cannot be suspended.' });
    return;
  }

  const updated = await storeService.updateUser(id, { status });
  await storeService.logActivity({
    userId: req.user?.userId || 'admin',
    actorName: req.user?.name || 'Administrator',
    actorRole: 'admin',
    action: 'USER_STATUS_UPDATED',
    details: `Set ${target.email} status to ${status}`,
  });

  if (updated) {
    const { passwordHash: _removed, ...safe } = updated;
    res.json({ user: safe });
  } else {
    res.status(404).json({ error: 'User not found.' });
  }
}

export async function getActivityLogsAdmin(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const logs = await storeService.listActivityLogs(100);
  res.json({ logs });
}

export async function getPublicOverview(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [institutions, certificates, health] = await Promise.all([
    storeService.listInstitutions({ status: 'approved' }),
    storeService.listCertificates(),
    blockchainService.checkHealth(),
  ]);

  const totalVerifications = certificates.reduce((sum, c) => sum + (c.verificationCount || 0), 0);
  res.json({
    stats: {
      approvedInstitutions: institutions.length,
      totalCertificates: certificates.length,
      revokedCertificates: certificates.filter((c) => c.status === 'revoked').length,
      totalVerifications,
    },
    institutions: institutions.map((i) => ({
      id: i.id,
      institutionName: i.institutionName,
      institutionCode: i.institutionCode,
      walletAddress: i.walletAddress,
      address: i.address,
    })),
    sampleCertificates: certificates.slice(0, 4).map((c) => ({
      certificateId: c.certificateId,
      studentName: c.studentName,
      degree: c.degree,
      institutionName: c.institutionName,
      status: c.status,
      issueDate: c.issueDate,
    })),
    blockchain: health,
  });
}

export async function getPublicTransactions(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const health = await blockchainService.checkHealth();
  res.json({
    blockchain: health,
    transactions: blockchainService.getTransactionHistory(),
  });
}
