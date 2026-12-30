import { env } from '../config/env.ts';

export interface IpfsUploadResult {
  enabled: boolean;
  cid?: string;
  gatewayUrl?: string;
}

/**
 * Optional IPFS pinning service for decentralized certificate file archival.
 * Set IPFS_PINATA_JWT in environment variables to enable live pinning.
 */
export async function uploadPdfToIpfsIfConfigured(
  pdfBuffer: Buffer,
  fileName: string
): Promise<IpfsUploadResult> {
  if (!env.ipfsPinataJwt) {
    return { enabled: false };
  }

  const formData = new FormData();
  const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
  formData.append('file', blob, fileName);

  const response = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.ipfsPinataJwt}`,
    },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`IPFS upload failed with status ${response.status}`);
  }

  const data = (await response.json()) as { IpfsHash?: string };
  if (!data.IpfsHash) {
    throw new Error('IPFS upload did not return an IpfsHash');
  }

  const gateway = env.ipfsGatewayUrl || 'https://gateway.pinata.cloud/ipfs';
  return {
    enabled: true,
    cid: data.IpfsHash,
    gatewayUrl: `${gateway.replace(/\/+$/, '')}/${data.IpfsHash}`,
  };
}
