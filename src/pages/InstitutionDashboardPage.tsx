import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  FilePlus2,
  Wallet,
  Download,
  AlertTriangle,
  QrCode,
  Search,
  Users,
  Files,
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, downloadPdfWithAuth } from '../services/api.ts';
import { connectMetaMaskWallet } from '../services/wallet.ts';
import type { Certificate, Institution, User } from '../types/index.ts';

export function InstitutionDashboardPage() {
  const { token, institution, updateUserState, user } = useAuth();
  const { showToast } = useToast();

  const [currentInst, setCurrentInst] = useState<Institution | null>(institution);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectingWallet, setConnectingWallet] = useState(false);

  const [activeTab, setActiveTab] = useState<'certificates' | 'students'>('certificates');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'issued' | 'revoked'>('all');
  const [qrModalCert, setQrModalCert] = useState<Certificate | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [profileRes, certRes] = await Promise.all([
        apiRequest<{ user: User; institution: Institution | null }>('/api/auth/profile', {}, token),
        apiRequest<{ certificates: Certificate[]; total: number }>(
          '/api/certificates?limit=50',
          {},
          token
        ),
      ]);
      setCurrentInst(profileRes.institution);
      updateUserState(profileRes.user, profileRes.institution);
      setCertificates(certRes.certificates);
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [token, showToast, updateUserState]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBindMetaMask = async () => {
    if (!token) return;
    setConnectingWallet(true);
    try {
      const wallet = await connectMetaMaskWallet();
      const res = await apiRequest<{ institution: Institution }>(
        '/api/institutions/me/wallet',
        {
          method: 'PATCH',
          body: JSON.stringify({ walletAddress: wallet.address }),
        },
        token
      );
      setCurrentInst(res.institution);
      if (user) updateUserState(user, res.institution);
      showToast(`Wallet bound to ${wallet.address.slice(0, 10)}...`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'warning');
    } finally {
      setConnectingWallet(false);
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

  const issuedCount = certificates.filter((c) => c.status === 'issued').length;
  const revokedCount = certificates.filter((c) => c.status === 'revoked').length;
  const uniqueStudents = new Set(certificates.map((c) => c.studentId)).size;

  const filteredCerts = useMemo(() => {
    return certificates.filter((cert) => {
      if (statusFilter !== 'all' && cert.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          cert.certificateId.toLowerCase().includes(q) ||
          cert.studentName.toLowerCase().includes(q) ||
          cert.studentId.toLowerCase().includes(q) ||
          cert.degree.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [certificates, search, statusFilter]);

  const studentRoster = useMemo(() => {
    const map = new Map<
      string,
      {
        studentId: string;
        studentName: string;
        studentEmail?: string;
        department: string;
        degrees: string[];
        totalCerts: number;
        activeCerts: number;
        latestCertId: string;
      }
    >();

    for (const cert of certificates) {
      const existing = map.get(cert.studentId);
      if (!existing) {
        map.set(cert.studentId, {
          studentId: cert.studentId,
          studentName: cert.studentName,
          studentEmail: cert.studentEmail,
          department: cert.department,
          degrees: [cert.degree],
          totalCerts: 1,
          activeCerts: cert.status === 'issued' ? 1 : 0,
          latestCertId: cert.certificateId,
        });
      } else {
        existing.totalCerts += 1;
        if (cert.status === 'issued') existing.activeCerts += 1;
        if (!existing.degrees.includes(cert.degree)) existing.degrees.push(cert.degree);
      }
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values()).filter(
      (s) =>
        !q ||
        s.studentName.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
    );
  }, [certificates, search]);

  return (
    <DashboardLayout
      title={currentInst?.institutionName || 'Institution Dashboard'}
      breadcrumbs={['Institution', 'Overview']}
      action={
        currentInst?.approvalStatus === 'approved' ? (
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
      {/* Approval Gate Notice */}
      {currentInst && currentInst.approvalStatus !== 'approved' && (
        <div className="mb-6 bg-amber-50 border border-amber-300 rounded-xl p-5 flex items-start gap-4">
          <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Institution Approval Status: {currentInst.approvalStatus.toUpperCase()}
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              {currentInst.approvalStatus === 'pending'
                ? 'Your registration is awaiting administrator review and on-chain wallet authorization. Certificate issuance unlocks automatically once approved.'
                : `Registration was rejected: ${currentInst.rejectionReason || 'Please contact support.'}`}
            </p>
          </div>
        </div>
      )}

      {/* KPI Metrics */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8"
      >
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs text-slate-500">Approval Status</div>
          <div className="mt-2">
            <StatusBadge status={currentInst?.approvalStatus || 'pending'} />
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs text-slate-500">Active Issued Certificates</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#142B4A] tabular-nums">
            {issuedCount}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs text-slate-500">Graduates / Students</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#2563EB] tabular-nums">
            {uniqueStudents}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs text-slate-500">Revoked Certificates</div>
          <div className="mt-1 font-display text-2xl font-bold text-[#DC2626] tabular-nums">
            {revokedCount}
          </div>
        </div>
      </motion.div>

      {/* Institution Profile & MetaMask Wallet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-base font-bold text-[#142B4A]">
              Institution Profile & Blockchain Signer
            </h2>
            {currentInst && (
              <StatusBadge
                status={currentInst.onChainAuthorized ? 'confirmed' : 'pending'}
                label={currentInst.onChainAuthorized ? 'On-Chain Signer' : 'Pending Signer'}
              />
            )}
          </div>
          {currentInst ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Institution Code</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">
                  {currentInst.institutionCode}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Official Email</div>
                <div className="text-slate-900 mt-0.5">{currentInst.email}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-xs text-slate-500">Campus Address</div>
                <div className="text-slate-700 mt-0.5">{currentInst.address}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Authorized Wallet Address</span>
                  <CopyButton value={currentInst.walletAddress} label="Wallet" />
                </div>
                <div className="font-mono text-xs text-slate-800 mt-1 break-all">
                  {currentInst.walletAddress}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Loading institution profile...</p>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#142B4A]">
              MetaMask Wallet Connection
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Connect your browser MetaMask wallet to bind your institutional Ethereum address for
              on-chain signing and verification transparency.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={connectingWallet}
              onClick={handleBindMetaMask}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#142B4A] hover:bg-[#1e3d68] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              <Wallet className="w-4 h-4" />
              <span>{connectingWallet ? 'Connecting...' : 'Connect MetaMask Wallet'}</span>
            </button>
            <Link
              to="/transactions"
              className="inline-flex items-center px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-[#142B4A] text-xs font-semibold rounded-lg transition-colors"
            >
              Transaction History
            </Link>
          </div>
        </div>
      </div>

      {/* Certificates & Student Management Tabs */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="inline-flex p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('certificates')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'certificates'
                    ? 'bg-white text-[#142B4A] shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                <Files className="w-3.5 h-3.5" />
                <span>Certificates ({certificates.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'students' ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Student Roster ({studentRoster.length})</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, ID, degree..."
                className="w-full h-9 pl-9 pr-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>

            {activeTab === 'certificates' && (
              <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
                {(['all', 'issued', 'revoked'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                      statusFilter === s ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <Link
              to="/certificates"
              className="text-xs font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
            >
              Manage All
            </Link>
          </div>
        </div>

        {activeTab === 'certificates' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Certificate ID</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Degree</th>
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {loading && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Loading certificates...
                    </td>
                  </tr>
                )}
                {!loading && filteredCerts.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No certificates match your criteria.{' '}
                      {currentInst?.approvalStatus === 'approved' && certificates.length === 0 && (
                        <Link
                          to="/institution/issue"
                          className="text-[#2563EB] font-semibold hover:underline"
                        >
                          Issue your first certificate
                        </Link>
                      )}
                    </td>
                  </tr>
                )}
                {filteredCerts.slice(0, 12).map((cert) => (
                  <tr key={cert.certificateId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6 font-mono text-xs font-semibold text-[#142B4A]">
                      {cert.certificateId}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{cert.studentName}</div>
                      <div className="text-xs font-mono text-slate-500">{cert.studentId}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{cert.degree}</td>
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-6">Student ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Degrees Awarded</th>
                  <th className="py-3 px-4 text-right">Credentials</th>
                  <th className="py-3 px-6 text-right">Latest Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {studentRoster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      No graduate records found yet.
                    </td>
                  </tr>
                ) : (
                  studentRoster.map((student) => (
                    <tr key={student.studentId} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6 font-mono text-xs font-semibold text-[#142B4A]">
                        {student.studentId}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{student.studentName}</div>
                        {student.studentEmail && (
                          <div className="text-xs text-slate-500">{student.studentEmail}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{student.department}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        {student.degrees.join(', ')}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums">
                        {student.activeCerts} active / {student.totalCerts} total
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <Link
                          to={`/certificates/${encodeURIComponent(student.latestCertId)}`}
                          className="text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          View {student.latestCertId}
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* QR Code Modal */}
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
