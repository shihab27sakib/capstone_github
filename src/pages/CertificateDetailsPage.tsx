import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, ExternalLink, Printer } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CertificatePreviewCard } from '../components/CertificatePreviewCard.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, downloadPdfWithAuth } from '../services/api.ts';
import type { Certificate } from '../types/index.ts';

export function CertificateDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { token, user } = useAuth();
  const { showToast } = useToast();

  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);

  const fetchCert = async () => {
    if (!token || !id) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ certificate: Certificate }>(
        `/api/certificates/${encodeURIComponent(id)}`,
        {},
        token
      );
      setCertificate(res.certificate);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCert();
  }, [id, token]);

  const handleRevoke = async (reason?: string) => {
    if (!token || !certificate) return;
    setRevoking(true);
    try {
      await apiRequest(
        `/api/certificates/${encodeURIComponent(certificate.certificateId)}/revoke`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
        token
      );
      showToast('Certificate revoked on blockchain.', 'warning');
      setRevokeOpen(false);
      await fetchCert();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <DashboardLayout
      title={certificate?.certificateId || 'Certificate Details'}
      breadcrumbs={['Certificates', id || 'Details']}
      action={
        certificate ? (
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadPdfWithAuth(
                  `/api/certificates/${encodeURIComponent(certificate.certificateId)}/download`,
                  `${certificate.certificateId}.pdf`,
                  token
                ).catch((err) => showToast((err as Error).message, 'error'))
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#142B4A] hover:bg-[#1e3d68] rounded-lg whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download QR PDF</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading certificate details...
        </div>
      ) : error || !certificate ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-[#DC2626]">
          {error || 'Certificate not found.'}
        </div>
      ) : (
        <div className="space-y-6">
          <CertificatePreviewCard certificate={certificate} />

          <div className="bg-white rounded-xl border border-slate-200 p-6 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-[#142B4A]">
                Cryptographic & On-Chain Metadata
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to={`/verify/${encodeURIComponent(certificate.certificateId)}`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Public Verification View</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                {(user?.role === 'admin' || user?.role === 'institution') &&
                  certificate.status === 'issued' && (
                    <button
                      type="button"
                      onClick={() => setRevokeOpen(true)}
                      className="px-3 py-1.5 text-xs font-semibold text-[#DC2626] bg-red-50 hover:bg-red-100 border border-red-200 rounded-md"
                    >
                      Revoke Certificate
                    </button>
                  )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>SHA-256 Document Hash</span>
                  <CopyButton value={certificate.documentHash} label="SHA-256" />
                </div>
                <div className="font-mono text-xs text-slate-800 break-all mt-1">
                  {certificate.documentHash}
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Blockchain Transaction Hash</span>
                  <CopyButton value={certificate.transactionHash} label="Tx" />
                </div>
                <div className="font-mono text-xs text-slate-800 break-all mt-1">
                  {certificate.transactionHash}
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Issuer Wallet Address</span>
                  <CopyButton value={certificate.issuerWalletAddress} label="Wallet" />
                </div>
                <div className="font-mono text-xs text-slate-800 break-all mt-1">
                  {certificate.issuerWalletAddress}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Block & Verification Count</div>
                <div className="font-mono text-xs text-slate-800 mt-1 tabular-nums">
                  Block #{certificate.blockNumber} · {certificate.verificationCount} verifications
                </div>
              </div>
              {certificate.ipfsCid && (
                <div className="md:col-span-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>IPFS Content Identifier (CID)</span>
                    <CopyButton value={certificate.ipfsCid} label="CID" />
                  </div>
                  <div className="font-mono text-xs text-slate-800 break-all mt-1">
                    {certificate.ipfsCid}
                  </div>
                </div>
              )}
              {certificate.status === 'revoked' && (
                <div className="md:col-span-2 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <strong>Revoked:</strong> {certificate.revocationReason || 'Revoked by authority'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={revokeOpen}
        title="Revoke Certificate On-Chain"
        description={`Are you sure you want to permanently revoke ${certificate?.certificateId || ''}?`}
        confirmLabel="Revoke Certificate"
        requireReason
        loading={revoking}
        onCancel={() => setRevokeOpen(false)}
        onConfirm={handleRevoke}
      />
    </DashboardLayout>
  );
}
