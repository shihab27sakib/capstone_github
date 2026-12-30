import type { Response } from 'express';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.ts';
import { storeService, sanitizeString } from '../services/storeService.ts';
import { signJwtToken, type AuthenticatedRequest } from '../middleware/auth.ts';
import { blockchainService } from '../blockchain/evmService.ts';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function getAdminStatus(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const adminCount = await storeService.countAdmins();
  res.json({
    adminClaimed: adminCount > 0,
    envPasscodeConfigured: Boolean(env.adminPasscode),
  });
}

export async function claimFirstAdmin(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (env.adminPasscode) {
      res.status(403).json({
        error: 'Admin passcode is managed via server environment configuration.',
      });
      return;
    }

    const existingAdmins = await storeService.countAdmins();
    if (existingAdmins > 0) {
      res.status(409).json({
        error: 'An administrator account has already been claimed. Please sign in instead.',
      });
      return;
    }

    const name = sanitizeString(req.body?.name);
    const email = sanitizeString(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!name || !isValidEmail(email) || password.length < 8) {
      res.status(400).json({
        error: 'Valid name, email, and password (minimum 8 characters) are required.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await storeService.createUser({
      name,
      email,
      passwordHash,
      role: 'admin',
    });

    await storeService.logActivity({
      userId: user.id,
      actorName: user.name,
      actorRole: 'admin',
      action: 'ADMIN_CLAIMED',
      details: `First-run administrator account initialized (${user.email})`,
    });

    const token = signJwtToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: 'admin',
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function adminLogin(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const email = sanitizeString(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!password) {
      res.status(400).json({ error: 'Credentials are required.' });
      return;
    }

    // Environment-configured ADMIN_PASSCODE overrides fallback claimed admin password
    if (env.adminPasscode && password === env.adminPasscode) {
      const adminEmail = email && isValidEmail(email) ? email : 'admin@veriledger.local';
      let adminUser = await storeService.findUserByEmail(adminEmail);
      if (!adminUser) {
        const hash = await bcrypt.hash(password, 10);
        adminUser = await storeService.createUser({
          name: 'System Administrator',
          email: adminEmail,
          passwordHash: hash,
          role: 'admin',
        });
      } else if (adminUser.role !== 'admin') {
        res.status(403).json({ error: 'Provided email belongs to a non-admin account.' });
        return;
      }

      const token = signJwtToken({
        userId: adminUser.id,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
      });

      await storeService.logActivity({
        userId: adminUser.id,
        actorName: adminUser.name,
        actorRole: 'admin',
        action: 'ADMIN_LOGIN',
        details: 'Administrator signed in via server passcode',
      });

      res.json({
        token,
        user: {
          id: adminUser.id,
          name: adminUser.name,
          email: adminUser.email,
          role: 'admin',
          createdAt: adminUser.createdAt,
        },
      });
      return;
    }

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Valid administrator email is required.' });
      return;
    }

    const user = await storeService.findUserByEmail(email);
    if (!user || user.role !== 'admin') {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const token = signJwtToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: 'admin',
    });

    await storeService.logActivity({
      userId: user.id,
      actorName: user.name,
      actorRole: 'admin',
      action: 'ADMIN_LOGIN',
      details: `Administrator signed in (${user.email})`,
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function registerUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const name = sanitizeString(req.body?.name);
    const email = sanitizeString(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const requestedRole = sanitizeString(req.body?.role) || 'student';
    const studentId = sanitizeString(req.body?.studentId);
    const department = sanitizeString(req.body?.department);

    // Public registration only permits student or institution roles
    if (requestedRole !== 'student' && requestedRole !== 'institution') {
      res.status(403).json({ error: 'Public registration is limited to student and institution accounts.' });
      return;
    }

    if (!name || !isValidEmail(email) || password.length < 8) {
      res.status(400).json({
        error: 'Valid full name, email address, and password (minimum 8 characters) are required.',
      });
      return;
    }

    if (requestedRole === 'student' && !studentId) {
      res.status(400).json({ error: 'Student ID is required for student registration.' });
      return;
    }

    const existing = await storeService.findUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await storeService.createUser({
      name,
      email,
      passwordHash,
      role: requestedRole,
      studentId: requestedRole === 'student' ? studentId : undefined,
      department: department || undefined,
    });

    await storeService.logActivity({
      userId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      details: `Registered ${user.role} account (${user.email})`,
    });

    const token = signJwtToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      studentId: user.studentId,
      institutionId: user.institutionId,
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        studentId: user.studentId,
        department: user.department,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function loginUser(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const email = sanitizeString(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const user = await storeService.findUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended by an administrator.' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    let institution = null;
    if (user.role === 'institution') {
      institution = user.institutionId
        ? await storeService.findInstitutionById(user.institutionId)
        : await storeService.findInstitutionByOwner(user.id);
    }

    const token = signJwtToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      studentId: user.studentId,
      institutionId: institution?.id || user.institutionId,
    });

    await storeService.logActivity({
      userId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_LOGIN',
      details: `${user.role} signed in (${user.email})`,
    });

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        studentId: user.studentId,
        institutionId: institution?.id || user.institutionId,
        department: user.department,
        createdAt: user.createdAt,
      },
      institution,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const user = await storeService.findUserById(req.user.userId);
  if (!user) {
    res.status(404).json({ error: 'User profile not found' });
    return;
  }

  let institution = null;
  if (user.role === 'institution') {
    institution = user.institutionId
      ? await storeService.findInstitutionById(user.institutionId)
      : await storeService.findInstitutionByOwner(user.id);
  }

  const { passwordHash: _removed, ...safeUser } = user;
  res.json({
    user: safeUser,
    institution,
    blockchain: {
      adminWallet: blockchainService.getAdminAddress(),
      contractAddress: blockchainService.getContractAddress(),
      network: blockchainService.getNetworkName(),
    },
  });
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const name = sanitizeString(req.body?.name);
  const department = sanitizeString(req.body?.department);
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  const patch: Record<string, unknown> = {};
  if (name) patch.name = name;
  if (department !== undefined) patch.department = department;
  if (newPassword) {
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    patch.passwordHash = await bcrypt.hash(newPassword, 10);
  }

  const updated = await storeService.updateUser(req.user.userId, patch);
  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const { passwordHash: _removed, ...safeUser } = updated;
  res.json({ user: safeUser });
}
