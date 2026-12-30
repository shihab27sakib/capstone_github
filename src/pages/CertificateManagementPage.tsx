import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Download, FilePlus2, QrCode } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, downloadPdfWithAuth } from '../services/api.ts';
import type { Certificate } from '../types/index.ts';

interface ListResponse {
  certificates: Certificate[];
  total: number;
  page: number;
  totalPages: number;
}

export function CertificateManagementPage() {
  const { token, user } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<ListResponse>({
    certificates: [],
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'issued' | 'revoked'>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [revokeTarget, setRevokeTarget] = useState<Certificate | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [qrModalCert, setQrModalCert] = useState<Certificate | null>(null);

  const loadCertificates = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '10');
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const res = await apiRequest<ListResponse>(`/api/certificates?${params.toString()}`, {}, token);
      setData(res);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [token, page, search, statusFilter, showToast]);

  useEffect(() => {
    loadCertificates();
  }, [loadCertificates]);

  const handleRevoke = async (reason?: string) => {
    if (!token || !revokeTarget) return;
    setRevoking(true);
    try {
      await apiRequest(
        `/api/certificates/${encodeURIComponent(revokeTarget.certificateId)}/revoke`,
        {
          method: 'POST',
          body: JSON.stringify({ reason }),
        },
        token
      );
      showToast(`Revoked ${revokeTarget.certificateId} on-chain.`, 'warning');
      setRevokeTarget(null);
      await loadCertificates();
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setRevoking(false);
    }
  };

  const handleDownloadQrPng = (cert: Certificate) => {
    const link = document.createElement('a');
    link.href = cert.qrCodeDataUrl;
    link.download = `${cert.certificateId}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <DashboardLayout
      title="Certificate Management"
      breadcrumbs={['Portal', 'Certificates']}
      action={
        user?.role === 'institution' ? (
          <Link
            to="/institution/issue"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Issue Certificate</span>
          </Link>
        ) : undefined
      }
    >
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, student, degree, hash..."
              className="w-full h-9 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
            />
          </div>

          <div className="inline-flex p-1 bg-slate-100 rounded-lg">
            {(['all', 'issued', 'revoked'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                  statusFilter === s ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-6">Certificate ID</th>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Degree & Department</th>
                <th className="py-3 px-4">Issue Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading certificates...
                  </td>
                </tr>
              )}
              {!loading && data.certificates.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No certificates found matching your criteria.
                  </td>
                </tr>
              )}
              {data.certificates.map((cert) => (
                <tr key={cert.certificateId} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-6 font-mono text-xs font-semibold text-[#142B4A] whitespace-nowrap">
                    {cert.certificateId}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900">{cert.studentName}</div>
                    <div className="text-xs font-mono text-slate-500">{cert.studentId}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="text-slate-900">{cert.degree}</div>
                    <div className="text-xs text-slate-500">
                      {cert.department} · {cert.institutionCode}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-600 tabular-nums">
                    {cert.issueDate}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={cert.status} />
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap space-x-3">
                    <button
                      type="button"
                      onClick={() => setQrModalCert(cert)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#142B4A]"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadPdfWithAuth(
                          `/api/certificates/${encodeURIComponent(cert.certificateId)}/download`,
                          `${cert.certificateId}.pdf`,
                          token
                        ).catch((err) => showToast((err as Error).message, 'error'))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[#142B4A]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PDF</span>
                    </button>
                    <Link
                      to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      Details
                    </Link>
                    {(user?.role === 'admin' || user?.role === 'institution') &&
                      cert.status === 'issued' && (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(cert)}
                          className="text-xs font-semibold text-[#DC2626] hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Showing page {data.page} of {data.totalPages} ({data.total} total)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {qrModalCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-sm w-full text-center space-y-4">
            <h3 className="font-display text-lg font-bold text-[#142B4A]">
              Verification QR Code
            </h3>
            <p className="font-mono text-xs text-slate-600">{qrModalCert.certificateId}</p>
            <img
              src={qrModalCert.qrCodeDataUrl}
              alt={`QR Code for ${qrModalCert.certificateId}`}
              className="w-52 h-52 mx-auto border border-slate-200 rounded-lg p-2"
            />
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadQrPng(qrModalCert)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download QR PNG</span>
              </button>
              <CopyButton value={qrModalCert.qrVerificationUrl} label="Verify URL" />
            </div>
            <p className="text-xs text-slate-500 break-all">{qrModalCert.qrVerificationUrl}</p>
            <button
              type="button"
              onClick={() => setQrModalCert(null)}
              className="w-full py-2 text-sm font-semibold text-white bg-[#142B4A] rounded-lg hover:bg-[#1e3d68]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke Certificate On-Chain"
        description={`Confirm revocation of ${revokeTarget?.certificateId || ''}? Once recorded on-chain, public verifiers will flag this credential as revoked.`}
        confirmLabel="Revoke Certificate"
        requireReason
        loading={revoking}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
      />
    </DashboardLayout>
  );
}
