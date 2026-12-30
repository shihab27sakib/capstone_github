import fs from 'fs';
import type { Response } from 'express';
import { storeService, sanitizeString } from '../services/storeService.ts';
import { type AuthenticatedRequest } from '../middleware/auth.ts';
import { calculateSha256, validatePdfBuffer } from '../services/hashService.ts';
import { generateCertificateQr } from '../services/qrService.ts';
import {
  generateAcademicCertificatePdf,
  embedQrIntoUploadedPdf,
  resolveSafeCertificatePath,
} from '../services/pdfService.ts';
import { uploadPdfToIpfsIfConfigured } from '../services/ipfsService.ts';
import {
  blockchainService,
  BlockchainUnavailableError,
} from '../blockchain/evmService.ts';

function resolveRequestBaseUrl(req: AuthenticatedRequest): string {
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host) {
    return `${proto}://${host}`;
  }
  return '';
}

export async function issueCertificate(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const institution = req.user.institutionId
      ? await storeService.findInstitutionById(req.user.institutionId)
      : await storeService.findInstitutionByOwner(req.user.userId);

    if (!institution) {
      res.status(404).json({ error: 'Institution profile not found for this account.' });
      return;
    }

    if (institution.approvalStatus !== 'approved') {
      res.status(403).json({
        error: `Only approved institutions can issue certificates. Current status: ${institution.approvalStatus}.`,
      });
      return;
    }

    const studentName = sanitizeString(req.body?.studentName);
    const studentId = sanitizeString(req.body?.studentId);
    const studentEmail = sanitizeString(req.body?.studentEmail).toLowerCase();
    const fatherName = sanitizeString(req.body?.fatherName);
    const motherName = sanitizeString(req.body?.motherName);
    const department = sanitizeString(req.body?.department);
    const degree = sanitizeString(req.body?.degree);
    const academicSession = sanitizeString(req.body?.academicSession);
    const passingYear = sanitizeString(req.body?.passingYear);
    const certificateType = sanitizeString(req.body?.certificateType) || 'Degree Certificate';
    const issueDate = sanitizeString(req.body?.issueDate) || new Date().toISOString().slice(0, 10);
    const useOfficialTemplate = String(req.body?.useOfficialTemplate) === 'true';

    if (!studentName || !studentId || !department || !degree || !academicSession || !passingYear) {
      res.status(400).json({
        error:
          'Student name, student ID, department, degree, academic session, and passing year are required.',
      });
      return;
    }

    if (!req.file && !useOfficialTemplate) {
      res.status(400).json({
        error: 'Please upload a valid certificate PDF or select the official academic template option.',
      });
      return;
    }

    let originalUploadHash: string | undefined;
    if (req.file) {
      const validation = await validatePdfBuffer(req.file.buffer);
      if (!validation.valid) {
        res.status(400).json({ error: validation.error || 'Invalid PDF file.' });
        return;
      }
      originalUploadHash = calculateSha256(req.file.buffer);
    }

    // Verify issuer wallet is actively authorized on-chain in DocumentVerification.sol
    await blockchainService.init();
    const onChainAuthorized = await blockchainService.isAuthorizedIssuer(institution.walletAddress);
    if (!onChainAuthorized) {
      res.status(403).json({
        error:
          'Institution wallet is not currently authorized on the DocumentVerification smart contract. Request administrator re-approval.',
      });
      return;
    }

    const certificateId = await storeService.generateNextCertificateId();
    const baseUrl = resolveRequestBaseUrl(req) || undefined;
    const qr = await generateCertificateQr(certificateId, baseUrl);

    const pdfPayload = {
      certificateId,
      studentName,
      studentId,
      fatherName: fatherName || undefined,
      motherName: motherName || undefined,
      institutionName: institution.institutionName,
      institutionCode: institution.institutionCode,
      institutionAddress: institution.address,
      department,
      degree,
      certificateType,
      academicSession,
      passingYear,
      issueDate,
      qrPngBuffer: qr.pngBuffer,
      verificationUrl: qr.verificationUrl,
      issuerWalletAddress: institution.walletAddress,
    };

    const finalPdfBuffer = req.file
      ? await embedQrIntoUploadedPdf(req.file.buffer, pdfPayload)
      : await generateAcademicCertificatePdf(pdfPayload);

    // Calculate SHA-256 fingerprint of the final QR-sealed downloadable certificate PDF
    const documentHash = calculateSha256(finalPdfBuffer);

    // Commit certificate fingerprint to DocumentVerification smart contract & await confirmation
    const txRecord = await blockchainService.issueDocument(
      certificateId,
      documentHash,
      institution.walletAddress
    );

    if (txRecord.status !== 'confirmed') {
      res.status(502).json({ error: 'Blockchain transaction did not confirm.' });
      return;
    }

    // Confirm on-chain state readback before persisting off-chain record
    const confirmedOnChain = await blockchainService.getDocument(certificateId);
    if (
      !confirmedOnChain.exists ||
      confirmedOnChain.documentHash.toLowerCase() !== documentHash.toLowerCase()
    ) {
      res.status(502).json({
        error: 'Smart contract readback failed to confirm the issued document hash.',
      });
      return;
    }

    // Persist PDF file securely inside confined uploads directory
    const fileReference = `${certificateId}.pdf`;
    const safePath = resolveSafeCertificatePath(fileReference);
    fs.writeFileSync(safePath, finalPdfBuffer);

    // Optional IPFS archival if configured
    let ipfsCid: string | undefined;
    try {
      const ipfsRes = await uploadPdfToIpfsIfConfigured(finalPdfBuffer, fileReference);
      if (ipfsRes.enabled && ipfsRes.cid) {
        ipfsCid = ipfsRes.cid;
      }
    } catch (ipfsErr) {
      console.warn('[IPFS] Optional IPFS upload skipped/failed:', (ipfsErr as Error).message);
    }

    const certificate = await storeService.createCertificate({
      certificateId,
      studentId,
      studentName,
      studentEmail: studentEmail || undefined,
      fatherName: fatherName || undefined,
      motherName: motherName || undefined,
      institutionId: institution.id,
      institutionName: institution.institutionName,
      institutionCode: institution.institutionCode,
      certificateType,
      department,
      degree,
      academicSession,
      passingYear,
      documentHash,
      originalUploadHash,
      fileReference,
      ipfsCid,
      transactionHash: txRecord.txHash,
      blockNumber: txRecord.blockNumber,
      issuerWalletAddress: institution.walletAddress,
      qrVerificationUrl: qr.verificationUrl,
      qrCodeDataUrl: qr.dataUrl,
      status: 'issued',
      issueDate,
      verificationCount: 0,
    });

    await storeService.logActivity({
      userId: req.user.userId,
      actorName: institution.institutionName,
      actorRole: 'institution',
      action: 'CERTIFICATE_ISSUED',
      certificateId: certificate.certificateId,
      details: `Issued ${certificate.certificateId} for ${studentName} (${studentId}) · tx ${txRecord.txHash.slice(0, 14)}...`,
    });

    res.status(201).json({
      certificate,
      transaction: txRecord,
    });
  } catch (err) {
    if (err instanceof BlockchainUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function listCertificates(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const search = sanitizeString(req.query?.search);
  const statusParam = sanitizeString(req.query?.status);
  const status = statusParam === 'issued' || statusParam === 'revoked' ? statusParam : undefined;
  const page = Math.max(1, Number(req.query?.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query?.limit) || 12));

  let filter: Parameters<typeof storeService.listCertificates>[0] = { search, status };

  if (req.user.role === 'institution') {
    const inst = req.user.institutionId
      ? await storeService.findInstitutionById(req.user.institutionId)
      : await storeService.findInstitutionByOwner(req.user.userId);
    if (!inst) {
      res.json({ certificates: [], total: 0, page, totalPages: 1 });
      return;
    }
    filter.institutionId = inst.id;
  } else if (req.user.role === 'student') {
    filter.studentId = req.user.studentId;
    filter.studentEmail = req.user.email;
  }

  const all = await storeService.listCertificates(filter);
  const total = all.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const paginated = all.slice((page - 1) * limit, page * limit);

  res.json({
    certificates: paginated,
    total,
    page,
    totalPages,
  });
}

export async function getCertificateById(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const id = sanitizeString(req.params.id);
  const cert = await storeService.findCertificateByIdOrCertId(id);
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }

  if (req.user.role === 'institution') {
    const inst = req.user.institutionId
      ? await storeService.findInstitutionById(req.user.institutionId)
      : await storeService.findInstitutionByOwner(req.user.userId);
    if (!inst || cert.institutionId !== inst.id) {
      res.status(403).json({ error: 'Access denied to another institution’s certificate.' });
      return;
    }
  } else if (req.user.role === 'student') {
    const matchesStudentId =
      req.user.studentId && cert.studentId.toLowerCase() === req.user.studentId.toLowerCase();
    const matchesEmail =
      cert.studentEmail && cert.studentEmail.toLowerCase() === req.user.email.toLowerCase();
    if (!matchesStudentId && !matchesEmail) {
      res.status(403).json({ error: 'Access denied to another student’s certificate.' });
      return;
    }
  }

  res.json({ certificate: cert });
}

export async function getCertificateQr(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = sanitizeString(req.params.id);
  const cert = await storeService.findCertificateByIdOrCertId(id);
  if (!cert) {
    res.status(404).json({ error: 'Certificate not found.' });
    return;
  }

  res.json({
    certificateId: cert.certificateId,
    qrVerificationUrl: cert.qrVerificationUrl,
    qrCodeDataUrl: cert.qrCodeDataUrl,
  });
}

export async function downloadCertificatePdf(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const id = sanitizeString(req.params.id);
    const cert = await storeService.findCertificateByIdOrCertId(id);
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }

    if (req.user?.role === 'institution') {
      const inst = req.user.institutionId
        ? await storeService.findInstitutionById(req.user.institutionId)
        : await storeService.findInstitutionByOwner(req.user.userId);
      if (!inst || cert.institutionId !== inst.id) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    } else if (req.user?.role === 'student') {
      const matchesStudentId =
        req.user.studentId && cert.studentId.toLowerCase() === req.user.studentId.toLowerCase();
      const matchesEmail =
        cert.studentEmail && cert.studentEmail.toLowerCase() === req.user.email.toLowerCase();
      if (!matchesStudentId && !matchesEmail) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    }

    const filePath = resolveSafeCertificatePath(cert.fileReference);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Certificate PDF file not found on storage.' });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateId}.pdf"`);
    res.sendFile(filePath);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function downloadSamplePublicCertificate(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const id = sanitizeString(req.params.certificateId).toUpperCase();
    // Only permit public sample download for showcase demonstration IDs
    if (id !== 'CERT-2026-0001' && id !== 'CERT-2026-0002') {
      res.status(403).json({ error: 'Direct PDF download requires authentication.' });
      return;
    }

    const cert = await storeService.findCertificateByCertId(id);
    if (!cert) {
      res.status(404).json({ error: 'Sample certificate not found.' });
      return;
    }

    const filePath = resolveSafeCertificatePath(cert.fileReference);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'PDF file unavailable.' });
      return;
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.certificateId}.pdf"`);
    res.sendFile(filePath);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function revokeCertificate(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const id = sanitizeString(req.params.id);
    const reason = sanitizeString(req.body?.reason) || 'Revoked by authorized administrator/issuer';

    const cert = await storeService.findCertificateByIdOrCertId(id);
    if (!cert) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }

    if (cert.status === 'revoked') {
      res.status(400).json({ error: 'Certificate is already revoked.' });
      return;
    }

    if (req.user.role === 'institution') {
      const inst = req.user.institutionId
        ? await storeService.findInstitutionById(req.user.institutionId)
        : await storeService.findInstitutionByOwner(req.user.userId);
      if (!inst || cert.institutionId !== inst.id) {
        res.status(403).json({ error: 'You can only revoke certificates issued by your institution.' });
        return;
      }
    } else if (req.user.role !== 'admin') {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    // Revoke on-chain first
    const txRecord = await blockchainService.revokeDocument(cert.certificateId, reason);
    const revokedAt = new Date().toISOString();

    const updated = await storeService.updateCertificate(cert.certificateId, {
      status: 'revoked',
      revokedAt,
      revocationReason: reason,
    });

    await storeService.logActivity({
      userId: req.user.userId,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'CERTIFICATE_REVOKED',
      certificateId: cert.certificateId,
      details: `Revoked ${cert.certificateId}: ${reason} (tx: ${txRecord.txHash.slice(0, 14)}...)`,
    });

    res.json({
      certificate: updated,
      transaction: txRecord,
    });
  } catch (err) {
    if (err instanceof BlockchainUnavailableError) {
      res.status(503).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
}

/**
 * METHOD A: Public QR / Certificate ID Verification.
 * Never marks authentic from DB alone — always reads smart contract state.
 */
export async function publicVerifyById(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const certificateId = sanitizeString(req.params.certificateId).toUpperCase();
    if (!certificateId) {
      res.status(400).json({ error: 'Certificate ID is required.' });
      return;
    }

    // Always query the blockchain smart contract first
    const onChainDoc = await blockchainService.getDocument(certificateId);
    const dbCert = await storeService.findCertificateByCertId(certificateId);

    if (!onChainDoc.exists) {
      res.json({
        verificationStatus: 'INVALID',
        headline: 'Invalid or Nonexistent Document',
        reason: `No certificate record for "${certificateId}" exists on the DocumentVerification smart contract.`,
        certificateId,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
      });
      return;
    }

    const [onChainVerify, issuerAuthorized] = await Promise.all([
      blockchainService.verifyDocument(certificateId, onChainDoc.documentHash),
      blockchainService.isAuthorizedIssuer(onChainDoc.issuer),
    ]);

    if (dbCert) {
      await storeService.incrementVerificationCount(certificateId);
    }

    // Detect off-chain database tampering if stored hash diverges from smart contract hash
    if (
      dbCert &&
      dbCert.documentHash.toLowerCase() !== onChainDoc.documentHash.toLowerCase()
    ) {
      res.json({
        verificationStatus: 'INVALID',
        headline: 'Registry Integrity Mismatch',
        reason:
          'The off-chain metadata hash does not match the immutable SHA-256 fingerprint stored on the DocumentVerification smart contract.',
        certificateId,
        expectedHash: onChainDoc.documentHash,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
        onChain: { ...onChainDoc, issuerAuthorized },
      });
      return;
    }

    if (onChainDoc.revoked || onChainVerify.isRevoked) {
      res.json({
        verificationStatus: 'REVOKED',
        headline: 'Revoked Document',
        reason:
          onChainDoc.revocationReason ||
          dbCert?.revocationReason ||
          'This certificate was revoked on the blockchain by the issuing authority or administrator.',
        certificateId,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
        onChain: { ...onChainDoc, issuerAuthorized },
        certificate: dbCert
          ? {
              certificateId: dbCert.certificateId,
              studentName: dbCert.studentName,
              studentId: dbCert.studentId,
              institutionName: dbCert.institutionName,
              institutionCode: dbCert.institutionCode,
              degree: dbCert.degree,
              department: dbCert.department,
              certificateType: dbCert.certificateType,
              academicSession: dbCert.academicSession,
              passingYear: dbCert.passingYear,
              issueDate: dbCert.issueDate,
              transactionHash: dbCert.transactionHash,
              blockNumber: dbCert.blockNumber,
              documentHash: dbCert.documentHash,
              qrCodeDataUrl: dbCert.qrCodeDataUrl,
              qrVerificationUrl: dbCert.qrVerificationUrl,
              revokedAt: dbCert.revokedAt,
              revocationReason: dbCert.revocationReason,
            }
          : null,
      });
      return;
    }

    if (onChainVerify.isValid) {
      res.json({
        verificationStatus: 'AUTHENTIC',
        headline: 'Authentic Document Verified on Blockchain',
        reason:
          'Cryptographic SHA-256 fingerprint matches the immutable smart contract record and has not been revoked.',
        certificateId,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
        onChain: { ...onChainDoc, issuerAuthorized },
        certificate: dbCert
          ? {
              certificateId: dbCert.certificateId,
              studentName: dbCert.studentName,
              studentId: dbCert.studentId,
              institutionName: dbCert.institutionName,
              institutionCode: dbCert.institutionCode,
              degree: dbCert.degree,
              department: dbCert.department,
              certificateType: dbCert.certificateType,
              academicSession: dbCert.academicSession,
              passingYear: dbCert.passingYear,
              issueDate: dbCert.issueDate,
              transactionHash: dbCert.transactionHash,
              blockNumber: dbCert.blockNumber,
              documentHash: dbCert.documentHash,
              qrCodeDataUrl: dbCert.qrCodeDataUrl,
              qrVerificationUrl: dbCert.qrVerificationUrl,
            }
          : null,
      });
      return;
    }

    res.json({
      verificationStatus: 'INVALID',
      headline: 'Invalid Document',
      reason: 'On-chain verification returned false.',
      certificateId,
      blockchainChecked: true,
      network: blockchainService.getNetworkName(),
      contractAddress: blockchainService.getContractAddress(),
    });
  } catch (err) {
    if (err instanceof BlockchainUnavailableError) {
      res.status(503).json({
        verificationStatus: 'UNAVAILABLE',
        headline: 'Verification Unavailable',
        reason:
          'The blockchain network is currently unreachable, so document authenticity cannot be verified at this time.',
        blockchainChecked: false,
        error: err.message,
      });
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
}

/**
 * METHOD B: Public PDF Upload Verification.
 * Computes SHA-256 of uploaded PDF and verifies directly against DocumentVerification.sol.
 */
export async function verifyUploadedPdf(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'Please upload a PDF certificate file to verify.' });
      return;
    }

    const validation = await validatePdfBuffer(req.file.buffer);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error || 'Uploaded file is not a valid PDF.' });
      return;
    }

    const uploadedHash = calculateSha256(req.file.buffer);
    const providedCertId = sanitizeString(req.body?.certificateId).toUpperCase();

    // Locate candidate certificate ID: explicit input -> embedded PDF metadata -> DB hash lookup
    let targetCertId = providedCertId || validation.embeddedCertificateId || '';
    if (!targetCertId) {
      const byHash = await storeService.findCertificateByHash(uploadedHash);
      if (byHash) {
        targetCertId = byHash.certificateId;
      }
    }

    // Also check health/connection to blockchain before concluding anything
    const health = await blockchainService.checkHealth();
    if (!health.available) {
      res.status(503).json({
        verificationStatus: 'UNAVAILABLE',
        headline: 'Verification Unavailable',
        reason:
          'The blockchain RPC node is offline. Document verification cannot be completed without on-chain verification.',
        uploadedHash,
        blockchainChecked: false,
      });
      return;
    }

    if (!targetCertId) {
      res.json({
        verificationStatus: 'INVALID',
        headline: 'Invalid or Unregistered Document',
        reason:
          'This PDF’s SHA-256 fingerprint does not match any issued certificate in the registry, and no Certificate ID was found.',
        uploadedHash,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
      });
      return;
    }

    const onChainDoc = await blockchainService.getDocument(targetCertId);
    const dbCert = await storeService.findCertificateByCertId(targetCertId);

    if (!onChainDoc.exists) {
      res.json({
        verificationStatus: 'INVALID',
        headline: 'Invalid Document',
        reason: `Certificate ID "${targetCertId}" does not exist on the blockchain.`,
        certificateId: targetCertId,
        uploadedHash,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
      });
      return;
    }

    const [onChainVerify, issuerAuthorized] = await Promise.all([
      blockchainService.verifyDocument(targetCertId, uploadedHash),
      blockchainService.isAuthorizedIssuer(onChainDoc.issuer),
    ]);

    if (dbCert) {
      await storeService.incrementVerificationCount(targetCertId);
    }

    const hashMatches = onChainDoc.documentHash.toLowerCase() === uploadedHash.toLowerCase();

    if (!hashMatches) {
      res.json({
        verificationStatus: 'INVALID',
        headline: 'Tampered or Modified Document (Hash Mismatch)',
        reason: `Uploaded PDF SHA-256 hash (${uploadedHash.slice(0, 16)}...) does NOT match the immutable on-chain hash (${onChainDoc.documentHash.slice(0, 16)}...) for ${targetCertId}.`,
        certificateId: targetCertId,
        uploadedHash,
        expectedHash: onChainDoc.documentHash,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
        onChain: { ...onChainDoc, issuerAuthorized },
      });
      return;
    }

    if (onChainDoc.revoked || onChainVerify.isRevoked) {
      res.json({
        verificationStatus: 'REVOKED',
        headline: 'Revoked Document',
        reason:
          onChainDoc.revocationReason ||
          dbCert?.revocationReason ||
          'Although the document hash matches, this certificate has been revoked on-chain.',
        certificateId: targetCertId,
        uploadedHash,
        expectedHash: onChainDoc.documentHash,
        blockchainChecked: true,
        network: blockchainService.getNetworkName(),
        contractAddress: blockchainService.getContractAddress(),
        onChain: { ...onChainDoc, issuerAuthorized },
        certificate: dbCert
          ? {
              certificateId: dbCert.certificateId,
              studentName: dbCert.studentName,
              studentId: dbCert.studentId,
              institutionName: dbCert.institutionName,
              institutionCode: dbCert.institutionCode,
              degree: dbCert.degree,
              department: dbCert.department,
              certificateType: dbCert.certificateType,
              academicSession: dbCert.academicSession,
              passingYear: dbCert.passingYear,
              issueDate: dbCert.issueDate,
              transactionHash: dbCert.transactionHash,
              blockNumber: dbCert.blockNumber,
              documentHash: dbCert.documentHash,
              revokedAt: dbCert.revokedAt,
              revocationReason: dbCert.revocationReason,
            }
          : null,
      });
      return;
    }

    res.json({
      verificationStatus: 'AUTHENTIC',
      headline: 'Authentic Document Verified',
      reason:
        'Uploaded PDF SHA-256 hash matches the immutable blockchain record and the certificate is active and unrevoked.',
      certificateId: targetCertId,
      uploadedHash,
      expectedHash: onChainDoc.documentHash,
      blockchainChecked: true,
      network: blockchainService.getNetworkName(),
      contractAddress: blockchainService.getContractAddress(),
      onChain: { ...onChainDoc, issuerAuthorized },
      certificate: dbCert
        ? {
            certificateId: dbCert.certificateId,
            studentName: dbCert.studentName,
            studentId: dbCert.studentId,
            institutionName: dbCert.institutionName,
            institutionCode: dbCert.institutionCode,
            degree: dbCert.degree,
            department: dbCert.department,
            certificateType: dbCert.certificateType,
            academicSession: dbCert.academicSession,
            passingYear: dbCert.passingYear,
            issueDate: dbCert.issueDate,
            transactionHash: dbCert.transactionHash,
            blockNumber: dbCert.blockNumber,
            documentHash: dbCert.documentHash,
            qrCodeDataUrl: dbCert.qrCodeDataUrl,
            qrVerificationUrl: dbCert.qrVerificationUrl,
          }
        : null,
    });
  } catch (err) {
    if (err instanceof BlockchainUnavailableError) {
      res.status(503).json({
        verificationStatus: 'UNAVAILABLE',
        headline: 'Verification Unavailable',
        reason: err.message,
        blockchainChecked: false,
      });
      return;
    }
    res.status(500).json({ error: (err as Error).message });
  }
}
