import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Download, QrCode, ExternalLink, FileText } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, downloadPdfWithAuth } from '../services/api.ts';
import type { Certificate } from '../types/index.ts';

export function StudentDashboardPage() {
  const { token, user } = useAuth();
  const { showToast } = useToast();

  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrModalCert, setQrModalCert] = useState<Certificate | null>(null);

  useEffect(() => {
    if (!token) return;
    apiRequest<{ certificates: Certificate[] }>('/api/certificates', {}, token)
      .then((res) => setCertificates(res.certificates))
      .catch((err) => showToast((err as Error).message, 'error'))
      .finally(() => setLoading(false));
  }, [token, showToast]);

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
      title="Student Credential Wallet"
      breadcrumbs={['Student', 'Dashboard']}
      action={
        <Link
          to="/verify"
          className="px-3.5 py-2 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
        >
          Public Verifier
        </Link>
      }
    >
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="bg-white rounded-xl border border-slate-200 p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-[#142B4A]">{user?.name}</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Student ID: <span className="font-mono font-medium">{user?.studentId || 'N/A'}</span> ·{' '}
            {user?.email}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <div className="text-xs text-slate-500">Issued Credentials</div>
          <div className="font-display text-2xl font-bold text-[#2563EB] tabular-nums">
            {certificates.length}
          </div>
        </div>
      </motion.div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading your issued certificates...
        </div>
      ) : certificates.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <h3 className="font-display text-lg font-bold text-[#142B4A]">No Certificates Found</h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            No academic certificates have been issued for Student ID{' '}
            <span className="font-mono">{user?.studentId}</span> or email{' '}
            <span className="font-mono">{user?.email}</span> yet.
          </p>
          <Link
            to="/verify"
            className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-blue-700"
          >
            Verify a Certificate by ID
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {certificates.map((cert) => (
            <div
              key={cert.certificateId}
              className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#2563EB]">
                        {cert.certificateId}
                      </span>
                      <CopyButton value={cert.certificateId} label="ID" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#142B4A] mt-1">
                      {cert.degree}
                    </h3>
                    <p className="text-sm text-slate-600 mt-0.5">{cert.institutionName}</p>
                  </div>
                  <StatusBadge status={cert.status} />
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Department</span>
                    <div className="font-medium text-slate-800 mt-0.5">{cert.department}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">Issue Date</span>
                    <div className="font-mono text-slate-800 mt-0.5 tabular-nums">
                      {cert.issueDate}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Blockchain Tx Hash</span>
                      <CopyButton value={cert.transactionHash} label="Tx" />
                    </div>
                    <div className="font-mono text-slate-600 truncate mt-1">
                      {cert.transactionHash}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadPdfWithAuth(
                      `/api/certificates/${encodeURIComponent(cert.certificateId)}/download`,
                      `${cert.certificateId}.pdf`,
                      token
                    ).catch((err) => showToast((err as Error).message, 'error'))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#142B4A] hover:bg-[#1e3d68] rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrModalCert(cert)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>View QR</span>
                </button>
                <Link
                  to={`/certificates/${encodeURIComponent(cert.certificateId)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-[#142B4A]"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Details</span>
                </Link>
                <Link
                  to={`/verify/${encodeURIComponent(cert.certificateId)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#2563EB] hover:underline ml-auto"
                >
                  <span>Verify Status</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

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
    </DashboardLayout>
  );
}
