import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import { PDFDocument } from 'pdf-lib';

process.env.VITEST_OR_TEST = '1';
process.env.PORT = '0';

import { createApp } from '../server.ts';
import {
  blockchainService,
  BlockchainService,
  BlockchainUnavailableError,
} from '../backend/blockchain/evmService.ts';
import { calculateSha256 } from '../backend/services/hashService.ts';

let server: Server;
let baseUrl = '';
const dataDir = path.resolve(process.cwd(), 'backend', 'data');
const uploadsDir = path.resolve(process.cwd(), 'backend', 'uploads');
const backupDir = path.resolve(process.cwd(), 'backend', '.test-backup');

function copyDirIfExists(src: string, dest: string) {
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true, force: true });
  }
}

before(async () => {
  // Preserve existing runtime data if present
  fs.rmSync(backupDir, { recursive: true, force: true });
  copyDirIfExists(dataDir, path.join(backupDir, 'data'));
  copyDirIfExists(uploadsDir, path.join(backupDir, 'uploads'));

  // Clean state for deterministic test run
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.rmSync(uploadsDir, { recursive: true, force: true });

  const app = await createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.rmSync(uploadsDir, { recursive: true, force: true });
  copyDirIfExists(path.join(backupDir, 'data'), dataDir);
  copyDirIfExists(path.join(backupDir, 'uploads'), uploadsDir);
  fs.rmSync(backupDir, { recursive: true, force: true });
});

async function apiJson(route: string, options: RequestInit = {}, token?: string) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${route}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test('End-to-end Capstone Workflow: Auth, Institution Approval, Issuance, QR/PDF Verification, Tampering, Revocation & Unavailable Safety', async () => {
  // 1. Public showcase verification works without login (Method A)
  const sampleVerify = await apiJson('/api/public/verify/CERT-2026-0001');
  assert.equal(sampleVerify.status, 200);
  assert.equal(sampleVerify.data.verificationStatus, 'AUTHENTIC');
  assert.equal(sampleVerify.data.blockchainChecked, true);
  assert.equal(sampleVerify.data.onChain.issuerAuthorized, true);

  const revokedSample = await apiJson('/api/public/verify/CERT-2026-0002');
  assert.equal(revokedSample.status, 200);
  assert.equal(revokedSample.data.verificationStatus, 'REVOKED');

  // 2. Unknown certificate returns INVALID
  const unknownVerify = await apiJson('/api/public/verify/CERT-9999-UNKNOWN');
  assert.equal(unknownVerify.status, 200);
  assert.equal(unknownVerify.data.verificationStatus, 'INVALID');

  // 3. First-run admin claim & login
  const adminStatusBefore = await apiJson('/api/auth/admin-status');
  assert.equal(adminStatusBefore.data.adminClaimed, false);

  const adminClaim = await apiJson('/api/auth/admin-claim', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Chief Registrar',
      email: 'admin@test.edu',
      password: 'AdminPassword123!',
    }),
  });
  assert.equal(adminClaim.status, 201);
  const adminToken: string = adminClaim.data.token;
  assert.ok(adminToken);

  // Duplicate admin claim must be blocked
  const duplicateClaim = await apiJson('/api/auth/admin-claim', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Attacker',
      email: 'attacker@test.edu',
      password: 'Password123!',
    }),
  });
  assert.equal(duplicateClaim.status, 409);

  // 4. Student registration & login
  const studentReg = await apiJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Liam Carter',
      email: 'liam@student.edu',
      studentId: 'STU-2026-7777',
      department: 'Computer Science',
      password: 'StudentPassword123!',
      role: 'student',
    }),
  });
  assert.equal(studentReg.status, 201);
  const studentToken: string = studentReg.data.token;

  const studentLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'liam@student.edu',
      password: 'StudentPassword123!',
    }),
  });
  assert.equal(studentLogin.status, 200);

  // 5. Access control: student cannot access admin dashboard or issue certificates
  const studentToAdmin = await apiJson('/api/admin/dashboard', {}, studentToken);
  assert.equal(studentToAdmin.status, 403);

  const unauthCerts = await apiJson('/api/certificates');
  assert.equal(unauthCerts.status, 401);

  // 6. Institution registration (starts pending)
  const instReg = await apiJson('/api/institutions/register', {
    method: 'POST',
    body: JSON.stringify({
      institutionName: 'Pacific Engineering University',
      institutionCode: 'PEU-2026',
      registrarName: 'Dr. Hannah Brooks',
      email: 'registrar@peu.edu',
      address: '900 Harbor Way',
      password: 'InstitutionPassword123!',
    }),
  });
  assert.equal(instReg.status, 201);
  assert.equal(instReg.data.institution.approvalStatus, 'pending');
  const instToken: string = instReg.data.token;
  const instId: string = instReg.data.institution.id;

  // 7. Pending institution cannot issue certificates
  const pendingForm = new FormData();
  pendingForm.append('studentName', 'Liam Carter');
  pendingForm.append('studentId', 'STU-2026-7777');
  pendingForm.append('department', 'Computer Science');
  pendingForm.append('degree', 'B.Sc. Software Engineering');
  pendingForm.append('academicSession', '2022-2026');
  pendingForm.append('passingYear', '2026');
  pendingForm.append('useOfficialTemplate', 'true');

  const pendingIssue = await apiJson(
    '/api/certificates/issue',
    { method: 'POST', body: pendingForm },
    instToken
  );
  assert.equal(pendingIssue.status, 403);

  // 8. Admin approves institution (registers wallet on DocumentVerification.sol)
  const approveRes = await apiJson(
    `/api/institutions/${encodeURIComponent(instId)}/approve`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status: 'approved' }),
    },
    adminToken
  );
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.institution.approvalStatus, 'approved');
  assert.equal(approveRes.data.institution.onChainAuthorized, true);
  assert.ok(approveRes.data.transaction.txHash.startsWith('0x'));

  // 9. Approved institution issues certificate with QR & SHA-256 on-chain
  const issueForm = new FormData();
  issueForm.append('studentName', 'Liam Carter');
  issueForm.append('studentId', 'STU-2026-7777');
  issueForm.append('studentEmail', 'liam@student.edu');
  issueForm.append('department', 'Computer Science');
  issueForm.append('degree', 'B.Sc. Software Engineering');
  issueForm.append('academicSession', '2022-2026');
  issueForm.append('passingYear', '2026');
  issueForm.append('useOfficialTemplate', 'true');

  const issuedRes = await apiJson(
    '/api/certificates/issue',
    { method: 'POST', body: issueForm },
    instToken
  );
  assert.equal(issuedRes.status, 201);
  const certId: string = issuedRes.data.certificate.certificateId;
  const storedHash: string = issuedRes.data.certificate.documentHash;
  assert.equal(storedHash.length, 64);
  assert.ok(issuedRes.data.certificate.qrCodeDataUrl.startsWith('data:image/png;base64,'));
  assert.ok(issuedRes.data.transaction.txHash.startsWith('0x'));

  // 10. QR endpoint returns public verification URL
  const qrRes = await apiJson(`/api/certificates/${encodeURIComponent(certId)}/qr`);
  assert.equal(qrRes.status, 200);
  assert.ok(qrRes.data.qrVerificationUrl.includes(`/verify/${certId}`));

  // 11. Student downloads their QR-enabled PDF certificate
  const pdfDownloadRes = await fetch(
    `${baseUrl}/api/certificates/${encodeURIComponent(certId)}/download`,
    {
      headers: { Authorization: `Bearer ${studentToken}` },
    }
  );
  assert.equal(pdfDownloadRes.status, 200);
  const pdfArrayBuffer = await pdfDownloadRes.arrayBuffer();
  const downloadedPdfBuffer = Buffer.from(pdfArrayBuffer);
  assert.equal(calculateSha256(downloadedPdfBuffer), storedHash);

  // 12. Method B: Authentic PDF upload verification passes
  const verifyAuthForm = new FormData();
  verifyAuthForm.append(
    'file',
    new Blob([downloadedPdfBuffer], { type: 'application/pdf' }),
    `${certId}.pdf`
  );
  const verifyAuthRes = await apiJson('/api/certificates/verify', {
    method: 'POST',
    body: verifyAuthForm,
  });
  assert.equal(verifyAuthRes.status, 200);
  assert.equal(verifyAuthRes.data.verificationStatus, 'AUTHENTIC');
  assert.equal(verifyAuthRes.data.onChain.issuerAuthorized, true);

  // 13. Method B: Modified/tampered PDF upload triggers Hash Mismatch (INVALID)
  const docToTamper = await PDFDocument.load(downloadedPdfBuffer);
  docToTamper.setTitle('Tampered Grade Transcript');
  const tamperedBytes = await docToTamper.save();
  const verifyTamperedForm = new FormData();
  verifyTamperedForm.append(
    'file',
    new Blob([new Uint8Array(tamperedBytes)], { type: 'application/pdf' }),
    `${certId}-tampered.pdf`
  );
  const verifyTamperedRes = await apiJson('/api/certificates/verify', {
    method: 'POST',
    body: verifyTamperedForm,
  });
  assert.equal(verifyTamperedRes.status, 200);
  assert.equal(verifyTamperedRes.data.verificationStatus, 'INVALID');

  // 14. Invalid non-PDF file upload is rejected with 400
  const invalidUploadForm = new FormData();
  invalidUploadForm.append(
    'file',
    new Blob(['not a pdf file'], { type: 'application/pdf' }),
    'spoofed.pdf'
  );
  const invalidUploadRes = await apiJson('/api/certificates/verify', {
    method: 'POST',
    body: invalidUploadForm,
  });
  assert.equal(invalidUploadRes.status, 400);

  // 15. Student profile update and filtered certificate listing
  const profileUpdateRes = await apiJson(
    '/api/auth/profile',
    {
      method: 'PATCH',
      body: JSON.stringify({ department: 'Computer Science & Engineering' }),
    },
    studentToken
  );
  assert.equal(profileUpdateRes.status, 200);
  assert.equal(profileUpdateRes.data.user.department, 'Computer Science & Engineering');

  const studentCertList = await apiJson('/api/certificates?search=B.Sc', {}, studentToken);
  assert.equal(studentCertList.status, 200);
  assert.equal(studentCertList.data.certificates.length, 1);

  // 16. Revoke certificate & verify both Method A and Method B return REVOKED
  const revokeRes = await apiJson(
    `/api/certificates/${encodeURIComponent(certId)}/revoke`,
    {
      method: 'POST',
      body: JSON.stringify({ reason: 'Issued with incorrect GPA' }),
    },
    instToken
  );
  assert.equal(revokeRes.status, 200);
  assert.equal(revokeRes.data.certificate.status, 'revoked');

  const verifyAfterRevoke = await apiJson(`/api/public/verify/${encodeURIComponent(certId)}`);
  assert.equal(verifyAfterRevoke.status, 200);
  assert.equal(verifyAfterRevoke.data.verificationStatus, 'REVOKED');

  // 17. Unreachable RPC node throws BlockchainUnavailableError & API returns 503 UNAVAILABLE
  const prevRpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  const prevContract = process.env.CONTRACT_ADDRESS;
  const prevPk = process.env.BLOCKCHAIN_PRIVATE_KEY;
  try {
    process.env.BLOCKCHAIN_RPC_URL = 'http://127.0.0.1:19999';
    process.env.CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
    process.env.BLOCKCHAIN_PRIVATE_KEY =
      '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

    const unreachableService = new BlockchainService();
    try {
      const health = await unreachableService.checkHealth();
      assert.equal(health.available, false);
      await assert.rejects(
        () => unreachableService.getDocument(certId),
        (err: unknown) => err instanceof BlockchainUnavailableError
      );
    } finally {
      unreachableService.destroy();
    }
  } finally {
    if (prevRpcUrl === undefined) delete process.env.BLOCKCHAIN_RPC_URL;
    else process.env.BLOCKCHAIN_RPC_URL = prevRpcUrl;
    if (prevContract === undefined) delete process.env.CONTRACT_ADDRESS;
    else process.env.CONTRACT_ADDRESS = prevContract;
    if (prevPk === undefined) delete process.env.BLOCKCHAIN_PRIVATE_KEY;
    else process.env.BLOCKCHAIN_PRIVATE_KEY = prevPk;
  }

  const originalGetDocument = blockchainService.getDocument.bind(blockchainService);
  blockchainService.getDocument = async () => {
    throw new BlockchainUnavailableError('RPC node offline');
  };
  try {
    const offlineVerify = await apiJson(`/api/public/verify/${encodeURIComponent(certId)}`);
    assert.equal(offlineVerify.status, 503);
    assert.equal(offlineVerify.data.verificationStatus, 'UNAVAILABLE');
    assert.equal(offlineVerify.data.blockchainChecked, false);
  } finally {
    blockchainService.getDocument = originalGetDocument;
  }
});
