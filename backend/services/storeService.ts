import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { isMongoConnected } from '../config/db.ts';
import { UserModel, type IUser, type UserRole } from '../models/User.ts';
import { InstitutionModel, type IInstitution, type ApprovalStatus } from '../models/Institution.ts';
import { CertificateModel, type ICertificate } from '../models/Certificate.ts';
import { ActivityLogModel, type IActivityLog } from '../models/ActivityLog.ts';
import { blockchainService } from '../blockchain/evmService.ts';
import { generateCertificateQr } from './qrService.ts';
import {
  generateAcademicCertificatePdf,
  ensureUploadsDir,
  resolveSafeCertificatePath,
} from './pdfService.ts';
import { calculateSha256 } from './hashService.ts';

interface LocalStoreData {
  users: IUser[];
  institutions: IInstitution[];
  certificates: ICertificate[];
  activityLogs: IActivityLog[];
  certCounter: number;
}

const STORE_PATH = path.resolve(process.cwd(), 'backend', 'data', 'store.json');

function ensureDataDir(): void {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readLocalStore(): LocalStoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const empty: LocalStoreData = {
      users: [],
      institutions: [],
      certificates: [],
      activityLogs: [],
      certCounter: 0,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2));
    return empty;
  }
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    return {
      users: [],
      institutions: [],
      certificates: [],
      activityLogs: [],
      certCounter: 0,
    };
  }
}

function writeLocalStore(data: LocalStoreData): void {
  ensureDataDir();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
  fs.renameSync(tmpPath, STORE_PATH);
}

function normalizeMongoDoc<T extends { id?: string }>(doc: any): T {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  obj.id = obj.id || String(obj._id);
  delete obj._id;
  delete obj.__v;
  return obj as T;
}

export function sanitizeString(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val.trim();
}

class StoreService {
  // ---- USERS ----
  async countAdmins(): Promise<number> {
    if (isMongoConnected()) {
      return UserModel.countDocuments({ role: 'admin' });
    }
    const db = readLocalStore();
    return db.users.filter((u) => u.role === 'admin').length;
  }

  async findUserByEmail(email: string): Promise<IUser | null> {
    const cleanEmail = sanitizeString(email).toLowerCase();
    if (!cleanEmail) return null;
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ email: cleanEmail });
      return doc ? normalizeMongoDoc<IUser>(doc) : null;
    }
    const db = readLocalStore();
    return db.users.find((u) => u.email.toLowerCase() === cleanEmail) || null;
  }

  async findUserById(id: string): Promise<IUser | null> {
    const cleanId = sanitizeString(id);
    if (!cleanId) return null;
    if (isMongoConnected()) {
      const doc = await UserModel.findById(cleanId).catch(() => null);
      return doc ? normalizeMongoDoc<IUser>(doc) : null;
    }
    const db = readLocalStore();
    return db.users.find((u) => u.id === cleanId) || null;
  }

  async createUser(input: Omit<IUser, 'id' | 'createdAt' | 'status'>): Promise<IUser> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await UserModel.create({
        ...input,
        email: input.email.toLowerCase(),
        status: 'active',
        createdAt: now,
      });
      return normalizeMongoDoc<IUser>(created);
    }
    const db = readLocalStore();
    if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) {
      throw new Error('An account with this email already exists');
    }
    const user: IUser = {
      ...input,
      email: input.email.toLowerCase(),
      id: crypto.randomUUID(),
      status: 'active',
      createdAt: now,
    };
    db.users.push(user);
    writeLocalStore(db);
    return user;
  }

  async updateUser(id: string, patch: Partial<IUser>): Promise<IUser | null> {
    if (isMongoConnected()) {
      const updated = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return updated ? normalizeMongoDoc<IUser>(updated) : null;
    }
    const db = readLocalStore();
    const idx = db.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    db.users[idx] = { ...db.users[idx], ...patch, id };
    writeLocalStore(db);
    return db.users[idx];
  }

  async listUsers(filter?: { role?: UserRole; search?: string }): Promise<Omit<IUser, 'passwordHash'>[]> {
    let users: IUser[];
    if (isMongoConnected()) {
      const query: Record<string, unknown> = {};
      if (filter?.role) query.role = filter.role;
      const docs = await UserModel.find(query).sort({ createdAt: -1 });
      users = docs.map((d) => normalizeMongoDoc<IUser>(d));
    } else {
      const db = readLocalStore();
      users = [...db.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (filter?.role) {
        users = users.filter((u) => u.role === filter.role);
      }
    }

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      users = users.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.studentId && u.studentId.toLowerCase().includes(q))
      );
    }

    return users.map(({ passwordHash: _removed, ...safe }) => safe);
  }

  // ---- INSTITUTIONS ----
  async createInstitution(
    input: Omit<IInstitution, 'id' | 'createdAt' | 'approvalStatus' | 'onChainAuthorized'> & {
      approvalStatus?: ApprovalStatus;
      onChainAuthorized?: boolean;
    }
  ): Promise<IInstitution> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await InstitutionModel.create({
        ...input,
        institutionCode: input.institutionCode.toUpperCase(),
        email: input.email.toLowerCase(),
        approvalStatus: input.approvalStatus || 'pending',
        onChainAuthorized: Boolean(input.onChainAuthorized),
        createdAt: now,
      });
      return normalizeMongoDoc<IInstitution>(created);
    }

    const db = readLocalStore();
    if (
      db.institutions.some(
        (i) =>
          i.institutionCode.toUpperCase() === input.institutionCode.toUpperCase() ||
          i.email.toLowerCase() === input.email.toLowerCase()
      )
    ) {
      throw new Error('Institution code or email is already registered');
    }

    const inst: IInstitution = {
      ...input,
      id: crypto.randomUUID(),
      institutionCode: input.institutionCode.toUpperCase(),
      email: input.email.toLowerCase(),
      approvalStatus: input.approvalStatus || 'pending',
      onChainAuthorized: Boolean(input.onChainAuthorized),
      createdAt: now,
    };
    db.institutions.push(inst);
    writeLocalStore(db);
    return inst;
  }

  async findInstitutionById(id: string): Promise<IInstitution | null> {
    const cleanId = sanitizeString(id);
    if (!cleanId) return null;
    if (isMongoConnected()) {
      const doc = await InstitutionModel.findById(cleanId).catch(() => null);
      return doc ? normalizeMongoDoc<IInstitution>(doc) : null;
    }
    const db = readLocalStore();
    return db.institutions.find((i) => i.id === cleanId) || null;
  }

  async findInstitutionByOwner(userId: string): Promise<IInstitution | null> {
    const cleanId = sanitizeString(userId);
    if (!cleanId) return null;
    if (isMongoConnected()) {
      const doc = await InstitutionModel.findOne({ ownerUserId: cleanId });
      return doc ? normalizeMongoDoc<IInstitution>(doc) : null;
    }
    const db = readLocalStore();
    return db.institutions.find((i) => i.ownerUserId === cleanId) || null;
  }

  async updateInstitution(id: string, patch: Partial<IInstitution>): Promise<IInstitution | null> {
    if (isMongoConnected()) {
      const updated = await InstitutionModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return updated ? normalizeMongoDoc<IInstitution>(updated) : null;
    }
    const db = readLocalStore();
    const idx = db.institutions.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    db.institutions[idx] = { ...db.institutions[idx], ...patch, id };
    writeLocalStore(db);
    return db.institutions[idx];
  }

  async listInstitutions(filter?: {
    status?: ApprovalStatus;
    search?: string;
  }): Promise<IInstitution[]> {
    let list: IInstitution[];
    if (isMongoConnected()) {
      const query: Record<string, unknown> = {};
      if (filter?.status) query.approvalStatus = filter.status;
      const docs = await InstitutionModel.find(query).sort({ createdAt: -1 });
      list = docs.map((d) => normalizeMongoDoc<IInstitution>(d));
    } else {
      const db = readLocalStore();
      list = [...db.institutions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (filter?.status) {
        list = list.filter((i) => i.approvalStatus === filter.status);
      }
    }

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      list = list.filter(
        (i) =>
          i.institutionName.toLowerCase().includes(q) ||
          i.institutionCode.toLowerCase().includes(q) ||
          i.email.toLowerCase().includes(q) ||
          i.walletAddress.toLowerCase().includes(q)
      );
    }

    return list;
  }

  // ---- CERTIFICATES ----
  async generateNextCertificateId(): Promise<string> {
    const year = new Date().getFullYear();
    if (isMongoConnected()) {
      const count = await CertificateModel.countDocuments();
      let seq = count + 1;
      while (true) {
        const candidate = `CERT-${year}-${String(seq).padStart(4, '0')}`;
        const exists = await CertificateModel.findOne({ certificateId: candidate });
        if (!exists) return candidate;
        seq++;
      }
    }

    const db = readLocalStore();
    let seq = Math.max(db.certCounter, db.certificates.length) + 1;
    while (true) {
      const candidate = `CERT-${year}-${String(seq).padStart(4, '0')}`;
      if (!db.certificates.some((c) => c.certificateId === candidate)) {
        db.certCounter = seq;
        writeLocalStore(db);
        return candidate;
      }
      seq++;
    }
  }

  async createCertificate(input: Omit<ICertificate, 'id' | 'createdAt'>): Promise<ICertificate> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await CertificateModel.create({
        ...input,
        certificateId: input.certificateId.toUpperCase(),
        createdAt: now,
      });
      return normalizeMongoDoc<ICertificate>(created);
    }

    const db = readLocalStore();
    if (db.certificates.some((c) => c.certificateId === input.certificateId.toUpperCase())) {
      throw new Error('Duplicate certificate ID');
    }
    const cert: ICertificate = {
      ...input,
      id: crypto.randomUUID(),
      certificateId: input.certificateId.toUpperCase(),
      createdAt: now,
    };
    db.certificates.unshift(cert);
    writeLocalStore(db);
    return cert;
  }

  async findCertificateByCertId(certificateId: string): Promise<ICertificate | null> {
    const clean = sanitizeString(certificateId).toUpperCase();
    if (!clean) return null;
    if (isMongoConnected()) {
      const doc = await CertificateModel.findOne({ certificateId: clean });
      return doc ? normalizeMongoDoc<ICertificate>(doc) : null;
    }
    const db = readLocalStore();
    return db.certificates.find((c) => c.certificateId.toUpperCase() === clean) || null;
  }

  async findCertificateByIdOrCertId(idOrCertId: string): Promise<ICertificate | null> {
    const clean = sanitizeString(idOrCertId);
    if (!clean) return null;
    const byCertId = await this.findCertificateByCertId(clean);
    if (byCertId) return byCertId;
    if (isMongoConnected()) {
      const doc = await CertificateModel.findById(clean).catch(() => null);
      return doc ? normalizeMongoDoc<ICertificate>(doc) : null;
    }
    const db = readLocalStore();
    return db.certificates.find((c) => c.id === clean) || null;
  }

  async findCertificateByHash(documentHash: string): Promise<ICertificate | null> {
    const clean = sanitizeString(documentHash).toLowerCase();
    if (!clean) return null;
    if (isMongoConnected()) {
      const doc = await CertificateModel.findOne({ documentHash: clean });
      return doc ? normalizeMongoDoc<ICertificate>(doc) : null;
    }
    const db = readLocalStore();
    return db.certificates.find((c) => c.documentHash.toLowerCase() === clean) || null;
  }

  async updateCertificate(
    certificateId: string,
    patch: Partial<ICertificate>
  ): Promise<ICertificate | null> {
    const clean = sanitizeString(certificateId).toUpperCase();
    if (isMongoConnected()) {
      const updated = await CertificateModel.findOneAndUpdate(
        { certificateId: clean },
        { $set: patch },
        { new: true }
      );
      return updated ? normalizeMongoDoc<ICertificate>(updated) : null;
    }
    const db = readLocalStore();
    const idx = db.certificates.findIndex((c) => c.certificateId.toUpperCase() === clean);
    if (idx === -1) return null;
    db.certificates[idx] = { ...db.certificates[idx], ...patch };
    writeLocalStore(db);
    return db.certificates[idx];
  }

  async incrementVerificationCount(certificateId: string): Promise<void> {
    const clean = sanitizeString(certificateId).toUpperCase();
    if (isMongoConnected()) {
      await CertificateModel.updateOne({ certificateId: clean }, { $inc: { verificationCount: 1 } });
      return;
    }
    const db = readLocalStore();
    const idx = db.certificates.findIndex((c) => c.certificateId.toUpperCase() === clean);
    if (idx !== -1) {
      db.certificates[idx].verificationCount = (db.certificates[idx].verificationCount || 0) + 1;
      writeLocalStore(db);
    }
  }

  async listCertificates(filter?: {
    institutionId?: string;
    studentId?: string;
    studentEmail?: string;
    status?: 'issued' | 'revoked';
    search?: string;
  }): Promise<ICertificate[]> {
    let list: ICertificate[];
    if (isMongoConnected()) {
      const query: Record<string, unknown> = {};
      if (filter?.institutionId) query.institutionId = filter.institutionId;
      if (filter?.status) query.status = filter.status;
      const docs = await CertificateModel.find(query).sort({ createdAt: -1 });
      list = docs.map((d) => normalizeMongoDoc<ICertificate>(d));
    } else {
      const db = readLocalStore();
      list = [...db.certificates].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (filter?.institutionId) {
        list = list.filter((c) => c.institutionId === filter.institutionId);
      }
      if (filter?.status) {
        list = list.filter((c) => c.status === filter.status);
      }
    }

    if (filter?.studentId || filter?.studentEmail) {
      const sid = filter.studentId?.toLowerCase();
      const semail = filter.studentEmail?.toLowerCase();
      list = list.filter(
        (c) =>
          (sid && c.studentId.toLowerCase() === sid) ||
          (semail && c.studentEmail?.toLowerCase() === semail)
      );
    }

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      list = list.filter(
        (c) =>
          c.certificateId.toLowerCase().includes(q) ||
          c.studentName.toLowerCase().includes(q) ||
          c.studentId.toLowerCase().includes(q) ||
          c.degree.toLowerCase().includes(q) ||
          c.institutionName.toLowerCase().includes(q) ||
          c.documentHash.toLowerCase().includes(q)
      );
    }

    return list;
  }

  // ---- ACTIVITY LOGS ----
  async logActivity(input: Omit<IActivityLog, 'id' | 'timestamp'>): Promise<IActivityLog> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await ActivityLogModel.create({ ...input, timestamp: now });
      return normalizeMongoDoc<IActivityLog>(created);
    }
    const db = readLocalStore();
    const log: IActivityLog = {
      ...input,
      id: crypto.randomUUID(),
      timestamp: now,
    };
    db.activityLogs.unshift(log);
    if (db.activityLogs.length > 500) {
      db.activityLogs = db.activityLogs.slice(0, 500);
    }
    writeLocalStore(db);
    return log;
  }

  async listActivityLogs(limit = 50): Promise<IActivityLog[]> {
    if (isMongoConnected()) {
      const docs = await ActivityLogModel.find().sort({ timestamp: -1 }).limit(limit);
      return docs.map((d) => normalizeMongoDoc<IActivityLog>(d));
    }
    const db = readLocalStore();
    return db.activityLogs.slice(0, limit);
  }

  // ---- INITIALIZE PUBLIC BLOCKCHAIN SHOWCASE (NO CREDENTIALS / NO PASSWORDS) ----
  async ensurePublicShowcaseData(): Promise<void> {
    ensureUploadsDir();
    const existingCerts = await this.listCertificates();
    if (existingCerts.length > 0) return;

    await blockchainService.init();

    // Register one showcase university institution (without a hardcoded login account)
    const showcaseWallet = blockchainService.getLocalDevWalletAddress(1);
    let inst = (await this.listInstitutions()).find((i) => i.institutionCode === 'OXB-2026');
    if (!inst) {
      const regTx = await blockchainService.registerIssuer(
        showcaseWallet,
        'OXB-2026',
        'Oxbridge Institute of Technology'
      );
      inst = await this.createInstitution({
        institutionName: 'Oxbridge Institute of Technology',
        institutionCode: 'OXB-2026',
        email: 'registrar@oxbridge-tech.edu',
        address: '140 University Crescent, Cambridge',
        website: 'https://oxbridge-tech.edu',
        registrarName: 'Dr. Eleanor Vance',
        walletAddress: showcaseWallet,
        approvalStatus: 'approved',
        onChainAuthorized: true,
        authorizationTxHash: regTx.txHash,
      });
    }

    const showcaseSpecs = [
      {
        certificateId: 'CERT-2026-0001',
        studentId: 'STU-2026-4102',
        studentName: 'Aarav Mehta',
        fatherName: 'Rajesh Mehta',
        motherName: 'Sunita Mehta',
        department: 'Computer Science & Engineering',
        degree: 'Bachelor of Science in Computer Science',
        certificateType: 'Degree Certificate',
        academicSession: '2022–2026',
        passingYear: '2026',
        issueDate: '2026-05-18',
        revokeReason: null as string | null,
      },
      {
        certificateId: 'CERT-2026-0002',
        studentId: 'STU-2026-4189',
        studentName: 'Clara Lindqvist',
        fatherName: 'Henrik Lindqvist',
        motherName: 'Astrid Lindqvist',
        department: 'Information Security & Cryptography',
        degree: 'Master of Science in Cybersecurity',
        certificateType: 'Degree Certificate',
        academicSession: '2024–2026',
        passingYear: '2026',
        issueDate: '2026-05-20',
        revokeReason: 'Superseded by corrected transcript revision',
      },
    ];

    for (const spec of showcaseSpecs) {
      const onChain = await blockchainService.getDocument(spec.certificateId);
      const qr = await generateCertificateQr(spec.certificateId);
      const pdfBuffer = await generateAcademicCertificatePdf({
        certificateId: spec.certificateId,
        studentName: spec.studentName,
        studentId: spec.studentId,
        fatherName: spec.fatherName,
        motherName: spec.motherName,
        institutionName: inst.institutionName,
        institutionCode: inst.institutionCode,
        institutionAddress: inst.address,
        department: spec.department,
        degree: spec.degree,
        certificateType: spec.certificateType,
        academicSession: spec.academicSession,
        passingYear: spec.passingYear,
        issueDate: spec.issueDate,
        qrPngBuffer: qr.pngBuffer,
        verificationUrl: qr.verificationUrl,
        issuerWalletAddress: showcaseWallet,
      });

      const docHash = calculateSha256(pdfBuffer);
      const fileRef = `${spec.certificateId}.pdf`;
      fs.writeFileSync(resolveSafeCertificatePath(fileRef), pdfBuffer);

      const existingTx = blockchainService
        .getTransactionHistory()
        .find((t) => t.certificateId === spec.certificateId);
      let txHash = existingTx?.txHash || '';
      let blockNumber = existingTx?.blockNumber || 1;
      if (!onChain.exists) {
        const issueTx = await blockchainService.issueDocument(
          spec.certificateId,
          docHash,
          showcaseWallet
        );
        txHash = issueTx.txHash;
        blockNumber = issueTx.blockNumber;
      }

      let revokedAt: string | undefined;
      if (spec.revokeReason) {
        const latest = await blockchainService.getDocument(spec.certificateId);
        if (!latest.revoked) {
          const revTx = await blockchainService.revokeDocument(spec.certificateId, spec.revokeReason);
          txHash = revTx.txHash;
          blockNumber = revTx.blockNumber;
        }
        revokedAt = new Date().toISOString();
      }

      await this.createCertificate({
        certificateId: spec.certificateId,
        studentId: spec.studentId,
        studentName: spec.studentName,
        fatherName: spec.fatherName,
        motherName: spec.motherName,
        institutionId: inst.id,
        institutionName: inst.institutionName,
        institutionCode: inst.institutionCode,
        certificateType: spec.certificateType,
        department: spec.department,
        degree: spec.degree,
        academicSession: spec.academicSession,
        passingYear: spec.passingYear,
        documentHash: docHash,
        fileReference: fileRef,
        transactionHash: txHash,
        blockNumber,
        issuerWalletAddress: showcaseWallet,
        qrVerificationUrl: qr.verificationUrl,
        qrCodeDataUrl: qr.dataUrl,
        status: spec.revokeReason ? 'revoked' : 'issued',
        issueDate: spec.issueDate,
        revokedAt,
        revocationReason: spec.revokeReason || undefined,
        verificationCount: spec.revokeReason ? 3 : 14,
      });
    }
  }
}

export const storeService = new StoreService();
