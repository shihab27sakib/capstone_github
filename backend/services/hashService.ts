import crypto from 'crypto';
import { PDFDocument } from 'pdf-lib';

export function calculateSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export interface PdfValidationResult {
  valid: boolean;
  pageCount?: number;
  embeddedCertificateId?: string;
  error?: string;
}

export async function validatePdfBuffer(buffer: Buffer): Promise<PdfValidationResult> {
  if (!buffer || buffer.length < 16) {
    return { valid: false, error: 'Uploaded file is empty or too small to be a valid PDF.' };
  }

  // Enforce strict %PDF- magic header check
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    return {
      valid: false,
      error: 'Invalid PDF file signature. File header does not match %PDF- specification.',
    };
  }

  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: false });
    const pageCount = pdfDoc.getPageCount();
    if (pageCount < 1) {
      return { valid: false, error: 'PDF document contains zero pages.' };
    }

    // Attempt to read VeriLedger embedded certificate identifier if present
    let embeddedCertificateId: string | undefined;
    const subject = pdfDoc.getSubject() || '';
    const match = subject.match(/VeriLedger Certificate ID:\s*([A-Z0-9-]+)/i);
    if (match?.[1]) {
      embeddedCertificateId = match[1].toUpperCase();
    } else {
      const keywords = pdfDoc.getKeywords();
      if (keywords) {
        const kwMatch = keywords.match(/\b(CERT-[0-9]{4}-[A-Z0-9]+)\b/i);
        if (kwMatch?.[1]) {
          embeddedCertificateId = kwMatch[1].toUpperCase();
        }
      }
    }

    return {
      valid: true,
      pageCount,
      embeddedCertificateId,
    };
  } catch (err) {
    return {
      valid: false,
      error: `Corrupted or encrypted PDF rejected: ${(err as Error).message}`,
    };
  }
}
