import QRCode from 'qrcode';
import { env } from '../config/env.ts';

export interface QrGenerationResult {
  verificationUrl: string;
  dataUrl: string;
  pngBuffer: Buffer;
}

export function buildPublicVerificationUrl(certificateId: string, baseUrl?: string): string {
  const origin = (baseUrl || env.appUrl).replace(/\/+$/, '');
  return `${origin}/verify/${encodeURIComponent(certificateId)}`;
}

export async function generateCertificateQr(
  certificateId: string,
  baseUrl?: string
): Promise<QrGenerationResult> {
  const verificationUrl = buildPublicVerificationUrl(certificateId, baseUrl);
  const options: QRCode.QRCodeToDataURLOptions = {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 280,
    color: {
      dark: '#142B4A',
      light: '#FFFFFF',
    },
  };

  const dataUrl = await QRCode.toDataURL(verificationUrl, options);
  const pngBuffer = await QRCode.toBuffer(verificationUrl, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 280,
    color: {
      dark: '#142B4A',
      light: '#FFFFFF',
    },
  });

  return {
    verificationUrl,
    dataUrl,
    pngBuffer,
  };
}
