import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface CertificatePdfPayload {
  certificateId: string;
  studentName: string;
  studentId: string;
  fatherName?: string;
  motherName?: string;
  institutionName: string;
  institutionCode: string;
  institutionAddress: string;
  department: string;
  degree: string;
  certificateType: string;
  academicSession: string;
  passingYear: string;
  issueDate: string;
  qrPngBuffer: Buffer;
  verificationUrl: string;
  issuerWalletAddress: string;
}

const UPLOADS_BASE_DIR = path.resolve(process.cwd(), 'backend', 'uploads', 'certificates');

export function ensureUploadsDir(): string {
  if (!fs.existsSync(UPLOADS_BASE_DIR)) {
    fs.mkdirSync(UPLOADS_BASE_DIR, { recursive: true });
  }
  return UPLOADS_BASE_DIR;
}

export function resolveSafeCertificatePath(fileReference: string): string {
  const baseDir = ensureUploadsDir();
  const safeName = path.basename(fileReference);
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid certificate file path');
  }
  return resolved;
}

/**
 * Generates a formal landscape academic certificate PDF with embedded QR code,
 * institutional header, borders, and signature lines.
 */
export async function generateAcademicCertificatePdf(
  payload: CertificatePdfPayload
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${payload.certificateType} - ${payload.studentName}`);
  pdfDoc.setAuthor(payload.institutionName);
  pdfDoc.setSubject(`VeriLedger Certificate ID: ${payload.certificateId}`);
  pdfDoc.setKeywords([payload.certificateId, payload.institutionCode, 'Blockchain Verified']);

  // A4 Landscape (841.89 x 595.28)
  const page = pdfDoc.addPage([841.89, 595.28]);
  const { width, height } = page.getSize();

  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const serifRegular = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const sansRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);

  const navy = rgb(0.078, 0.169, 0.29); // #142B4A
  const royal = rgb(0.145, 0.388, 0.922); // #2563EB
  const slate = rgb(0.32, 0.38, 0.46);
  const ink = rgb(0.08, 0.11, 0.16);
  const gold = rgb(0.68, 0.53, 0.22);
  const paper = rgb(0.992, 0.992, 0.985);

  // Subtle parchment background
  page.drawRectangle({ x: 0, y: 0, width, height, color: paper });

  // Formal Double Border
  page.drawRectangle({
    x: 24,
    y: 24,
    width: width - 48,
    height: height - 48,
    borderColor: navy,
    borderWidth: 2.5,
  });
  page.drawRectangle({
    x: 32,
    y: 32,
    width: width - 64,
    height: height - 64,
    borderColor: gold,
    borderWidth: 0.9,
  });

  // Subtle corner L-brackets
  const cornerLen = 14;
  const inset = 40;
  // Top-left
  page.drawLine({ start: { x: inset, y: height - inset }, end: { x: inset + cornerLen, y: height - inset }, thickness: 1.5, color: gold });
  page.drawLine({ start: { x: inset, y: height - inset }, end: { x: inset, y: height - inset - cornerLen }, thickness: 1.5, color: gold });
  // Top-right
  page.drawLine({ start: { x: width - inset, y: height - inset }, end: { x: width - inset - cornerLen, y: height - inset }, thickness: 1.5, color: gold });
  page.drawLine({ start: { x: width - inset, y: height - inset }, end: { x: width - inset, y: height - inset - cornerLen }, thickness: 1.5, color: gold });
  // Bottom-left
  page.drawLine({ start: { x: inset, y: inset }, end: { x: inset + cornerLen, y: inset }, thickness: 1.5, color: gold });
  page.drawLine({ start: { x: inset, y: inset }, end: { x: inset, y: inset + cornerLen }, thickness: 1.5, color: gold });
  // Bottom-right
  page.drawLine({ start: { x: width - inset, y: inset }, end: { x: width - inset - cornerLen, y: inset }, thickness: 1.5, color: gold });
  page.drawLine({ start: { x: width - inset, y: inset }, end: { x: width - inset, y: inset + cornerLen }, thickness: 1.5, color: gold });

  // Top Header Strip
  const instTitle = payload.institutionName.toUpperCase();
  const instWidth = serifBold.widthOfTextAtSize(instTitle, 20);
  page.drawText(instTitle, {
    x: (width - instWidth) / 2,
    y: height - 78,
    size: 20,
    font: serifBold,
    color: navy,
  });

  const addrText = `${payload.institutionAddress}  |  Code: ${payload.institutionCode}`;
  const addrWidth = sansRegular.widthOfTextAtSize(addrText, 9.5);
  page.drawText(addrText, {
    x: (width - addrWidth) / 2,
    y: height - 96,
    size: 9.5,
    font: sansRegular,
    color: slate,
  });

  // Divider line
  page.drawLine({
    start: { x: 140, y: height - 112 },
    end: { x: width - 140, y: height - 112 },
    thickness: 1,
    color: gold,
  });

  // Certificate Title
  const certTitle = payload.certificateType.toUpperCase();
  const certTitleWidth = serifBold.widthOfTextAtSize(certTitle, 25);
  page.drawText(certTitle, {
    x: (width - certTitleWidth) / 2,
    y: height - 152,
    size: 25,
    font: serifBold,
    color: navy,
  });

  const certifyLine = 'This is to certify that';
  const certifyWidth = serifRegular.widthOfTextAtSize(certifyLine, 13);
  page.drawText(certifyLine, {
    x: (width - certifyWidth) / 2,
    y: height - 186,
    size: 13,
    font: serifRegular,
    color: slate,
  });

  // Student Full Name
  const nameWidth = serifBold.widthOfTextAtSize(payload.studentName, 28);
  page.drawText(payload.studentName, {
    x: (width - nameWidth) / 2,
    y: height - 224,
    size: 28,
    font: serifBold,
    color: ink,
  });

  // Parentage & Student ID
  const subParts = [`Student ID: ${payload.studentId}`];
  if (payload.fatherName) subParts.push(`Son/Daughter of ${payload.fatherName}`);
  if (payload.motherName) subParts.push(`& ${payload.motherName}`);
  const subLine = subParts.join('  |  ');
  const subWidth = sansRegular.widthOfTextAtSize(subLine, 10.5);
  page.drawText(subLine, {
    x: (width - subWidth) / 2,
    y: height - 248,
    size: 10.5,
    font: sansRegular,
    color: slate,
  });

  // Degree Body Copy
  const body1 = `has satisfactorily completed all prescribed academic requirements in the Department of ${payload.department}`;
  const body1Width = serifRegular.widthOfTextAtSize(body1, 13);
  page.drawText(body1, {
    x: (width - body1Width) / 2,
    y: height - 284,
    size: 13,
    font: serifRegular,
    color: ink,
  });

  const body2 = 'and is hereby conferred the degree / credential of';
  const body2Width = serifRegular.widthOfTextAtSize(body2, 13);
  page.drawText(body2, {
    x: (width - body2Width) / 2,
    y: height - 304,
    size: 13,
    font: serifRegular,
    color: ink,
  });

  const degreeWidth = serifBold.widthOfTextAtSize(payload.degree, 21);
  page.drawText(payload.degree, {
    x: (width - degreeWidth) / 2,
    y: height - 338,
    size: 21,
    font: serifBold,
    color: royal,
  });

  const sessionLine = `Academic Session: ${payload.academicSession}   |   Passing Year: ${payload.passingYear}   |   Issued: ${payload.issueDate}`;
  const sessionWidth = sansRegular.widthOfTextAtSize(sessionLine, 10.5);
  page.drawText(sessionLine, {
    x: (width - sessionWidth) / 2,
    y: height - 368,
    size: 10.5,
    font: sansRegular,
    color: slate,
  });

  // Bottom Left: Signature Area
  page.drawLine({
    start: { x: 76, y: 120 },
    end: { x: 256, y: 120 },
    thickness: 1,
    color: navy,
  });
  page.drawText('Controller of Examinations / Registrar', {
    x: 76,
    y: 105,
    size: 9.5,
    font: sansBold,
    color: navy,
  });
  page.drawText(`Authorized Signatory · ${payload.institutionCode}`, {
    x: 76,
    y: 92,
    size: 8.5,
    font: sansRegular,
    color: slate,
  });

  // Bottom Center: Blockchain Reference & Certificate ID
  page.drawText(`Certificate ID: ${payload.certificateId}`, {
    x: 310,
    y: 124,
    size: 10,
    font: monoFont,
    color: navy,
  });
  page.drawText(`Issuer Wallet: ${payload.issuerWalletAddress.slice(0, 18)}...`, {
    x: 310,
    y: 108,
    size: 8.5,
    font: monoFont,
    color: slate,
  });
  page.drawText(`Verify online: ${payload.verificationUrl}`, {
    x: 310,
    y: 92,
    size: 8,
    font: sansRegular,
    color: royal,
  });

  // Bottom Right: Embedded QR Code Box
  const qrImage = await pdfDoc.embedPng(payload.qrPngBuffer);
  page.drawRectangle({
    x: width - 166,
    y: 62,
    width: 106,
    height: 118,
    color: rgb(1, 1, 1),
    borderColor: navy,
    borderWidth: 0.75,
  });
  page.drawImage(qrImage, {
    x: width - 157,
    y: 80,
    width: 88,
    height: 88,
  });
  page.drawText('SCAN TO VERIFY', {
    x: width - 146,
    y: 69,
    size: 7.5,
    font: sansBold,
    color: navy,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

/**
 * Stamps an uploaded institutional PDF with the VeriLedger QR verification seal,
 * Certificate ID, and metadata so its resulting SHA-256 hash can be committed on-chain.
 */
export async function embedQrIntoUploadedPdf(
  sourcePdfBuffer: Buffer,
  payload: CertificatePdfPayload
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.load(sourcePdfBuffer);
  pdfDoc.setSubject(`VeriLedger Certificate ID: ${payload.certificateId}`);
  pdfDoc.setKeywords([payload.certificateId, payload.institutionCode, 'Blockchain Verified']);

  const pages = pdfDoc.getPages();
  const firstPage = pages[0];
  const { width } = firstPage.getSize();

  const sansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const monoFont = await pdfDoc.embedFont(StandardFonts.Courier);
  const qrImage = await pdfDoc.embedPng(payload.qrPngBuffer);

  const boxWidth = 228;
  const boxHeight = 80;
  const boxX = Math.max(20, width - boxWidth - 22);
  const boxY = 20;

  // White crisp verification stamp box at bottom-right of page 1
  firstPage.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxWidth,
    height: boxHeight,
    color: rgb(0.985, 0.99, 1),
    borderColor: rgb(0.078, 0.169, 0.29),
    borderWidth: 1,
  });

  firstPage.drawImage(qrImage, {
    x: boxX + 8,
    y: boxY + 8,
    width: 64,
    height: 64,
  });

  firstPage.drawText('BLOCKCHAIN VERIFIED', {
    x: boxX + 80,
    y: boxY + 58,
    size: 8,
    font: sansBold,
    color: rgb(0.078, 0.169, 0.29),
  });

  firstPage.drawText(payload.certificateId, {
    x: boxX + 80,
    y: boxY + 44,
    size: 8.5,
    font: monoFont,
    color: rgb(0.145, 0.388, 0.922),
  });

  firstPage.drawText(`Issued: ${payload.issueDate}`, {
    x: boxX + 80,
    y: boxY + 30,
    size: 7.5,
    font: monoFont,
    color: rgb(0.32, 0.38, 0.46),
  });

  firstPage.drawText('Scan QR to verify record', {
    x: boxX + 80,
    y: boxY + 16,
    size: 7.5,
    font: sansBold,
    color: rgb(0.32, 0.38, 0.46),
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
