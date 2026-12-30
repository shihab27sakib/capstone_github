import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, QrCode, FileCheck2, Search, ShieldCheck, Download } from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { apiRequest } from '../services/api.ts';

interface OverviewResponse {
  stats: {
    approvedInstitutions: number;
    totalCertificates: number;
    revokedCertificates: number;
    totalVerifications: number;
  };
  sampleCertificates: Array<{
    certificateId: string;
    studentName: string;
    degree: string;
    institutionName: string;
    status: string;
    issueDate: string;
  }>;
  blockchain: {
    available: boolean;
    network: string;
    contractAddress: string;
    chainId: number;
    blockNumber: number;
  };
}

export function HomePage() {
  const navigate = useNavigate();
  const [certIdInput, setCertIdInput] = useState('');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);

  useEffect(() => {
    apiRequest<OverviewResponse>('/api/public/overview')
      .then(setOverview)
      .catch(() => {});
  }, []);

  const handleQuickVerify = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = certIdInput.trim().toUpperCase();
    if (cleaned) {
      navigate(`/verify/${encodeURIComponent(cleaned)}`);
    } else {
      navigate('/verify');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="flex-1">
        {/* Hero Split Section */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="lg:col-span-7 flex flex-col justify-center"
              >
                <p className="text-xs font-medium text-[#2563EB] tracking-wide mb-3">
                  Ethereum Smart Contract Registry · SHA-256 Fingerprinting
                </p>
                <h1
                  className="font-display font-bold text-[#142B4A] tracking-tight leading-[1.12] max-w-2xl"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
                >
                  Tamper-Proof Academic Document Verification
                </h1>
                <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                  Universities issue digitally sealed PDF certificates anchored to an immutable
                  Solidity smart contract. Employers and registrars verify authenticity in seconds
                  using QR codes or SHA-256 document hashing—without requiring a crypto wallet.
                </p>

                {/* Primary Verification Search & Single Primary Action */}
                <form
                  onSubmit={handleQuickVerify}
                  className="mt-8 flex flex-col sm:flex-row gap-3 max-w-xl"
                >
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={certIdInput}
                      onChange={(e) => setCertIdInput(e.target.value)}
                      placeholder="Enter Certificate ID (e.g., CERT-2026-0001)"
                      className="w-full h-12 pl-10 pr-4 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-12 px-6 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
                  >
                    <span>Verify Certificate</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="mt-5 flex flex-wrap items-center gap-6 text-sm text-slate-600">
                  <Link
                    to="/scan"
                    className="inline-flex items-center gap-2 font-medium text-[#142B4A] hover:text-[#2563EB] transition-colors"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Scan QR Code</span>
                  </Link>
                  <Link
                    to="/verify"
                    className="inline-flex items-center gap-2 font-medium text-[#142B4A] hover:text-[#2563EB] transition-colors"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    <span>Upload PDF to Verify</span>
                  </Link>
                  <Link
                    to="/register/institution"
                    className="inline-flex items-center gap-2 font-medium text-slate-600 hover:text-[#142B4A] transition-colors"
                  >
                    <span>Register Institution</span>
                  </Link>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: 0.05 }}
                className="lg:col-span-5 flex flex-col gap-3"
              >
                <div className="flex-1 min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src="/src/assets/images/hero_university_registry_1796716574959.jpg"
                    alt="University registrar and academic credential verification hall"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                {overview?.blockchain.contractAddress && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">
                        Active Registry Contract · {overview.blockchain.network}
                      </div>
                      <div className="font-mono text-xs text-[#142B4A] truncate">
                        {overview.blockchain.contractAddress}
                      </div>
                    </div>
                    <CopyButton value={overview.blockchain.contractAddress} label="Address" />
                  </div>
                )}
              </motion.div>
            </div>

            {/* Full-Width 4-Column Live Registry Metrics Strip */}
            <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <div className="text-xs text-slate-500">Approved Institutions</div>
                <div className="mt-1 font-display text-2xl font-bold text-[#142B4A] tabular-nums">
                  {overview?.stats.approvedInstitutions ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Certificates Anchored</div>
                <div className="mt-1 font-display text-2xl font-bold text-[#142B4A] tabular-nums">
                  {overview?.stats.totalCertificates ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Public Verifications</div>
                <div className="mt-1 font-display text-2xl font-bold text-[#142B4A] tabular-nums">
                  {overview?.stats.totalVerifications ?? '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Smart Contract Block</div>
                <div className="mt-1 font-mono text-2xl font-bold text-[#2563EB] tabular-nums">
                  #{overview?.blockchain.blockNumber ?? '—'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mechanism Breakdown */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#142B4A]">
              How Cryptographic Verification Eliminates Forgery
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Every credential is validated across three independent layers: PDF structure, SHA-256
              digest equality, and on-chain revocation state.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="text-sm font-semibold text-[#2563EB] mb-2">
                01. Authorized Issuance
              </div>
              <h3 className="font-display text-lg font-bold text-[#142B4A]">
                Role-Gated Smart Contract Registry
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Only administrator-approved universities registered in{' '}
                <span className="font-mono text-xs text-slate-800">DocumentVerification.sol</span>{' '}
                can commit certificate fingerprints on-chain.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="text-sm font-semibold text-[#2563EB] mb-2">
                02. Privacy-Preserving Hashing
              </div>
              <h3 className="font-display text-lg font-bold text-[#142B4A]">
                SHA-256 Fingerprints & QR Sealing
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                A deterministic 256-bit digest and unique verification QR code are bound to the PDF.
                Personal student records stay off-chain in secure storage.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <div className="text-sm font-semibold text-[#2563EB] mb-2">
                03. Zero-Trust Public Audit
              </div>
              <h3 className="font-display text-lg font-bold text-[#142B4A]">
                Instant Authentic, Tampered, or Revoked State
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Scanning the QR code or uploading the PDF queries the smart contract directly to
                prove issuer identity, hash integrity, and revocation status.
              </p>
            </div>
          </div>
        </section>

        {/* Live Showcase Registry Records */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-[#142B4A]">
                  Recent On-Chain Credential Records
                </h2>
                <p className="text-sm text-slate-500">
                  Test live verification or download sealed PDFs for sample authentic and revoked
                  blockchain certificates.
                </p>
              </div>
              <Link
                to="/verify"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Open Verification Portal</span>
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-6">Certificate ID</th>
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Degree</th>
                    <th className="py-3 px-4">Institution</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {(overview?.sampleCertificates || []).map((cert) => (
                    <tr key={cert.certificateId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-6 font-mono font-medium text-[#142B4A] whitespace-nowrap">
                        {cert.certificateId}
                      </td>
                      <td className="py-3.5 px-4 text-slate-900 font-medium">{cert.studentName}</td>
                      <td className="py-3.5 px-4 text-slate-600">{cert.degree}</td>
                      <td className="py-3.5 px-4 text-slate-600">{cert.institutionName}</td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={cert.status} />
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap space-x-3">
                        <a
                          href={`/api/public/sample-pdf/${encodeURIComponent(cert.certificateId)}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#142B4A]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </a>
                        <Link
                          to={`/verify/${encodeURIComponent(cert.certificateId)}`}
                          className="text-xs font-semibold text-[#2563EB] hover:underline"
                        >
                          Verify Record
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {(!overview || overview.sampleCertificates.length === 0) && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                        Loading public registry records...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Role Entry Cards */}
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#142B4A]">
                  Educational Institutions
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Submit accreditation details, bind an Ethereum wallet, and issue QR-sealed PDF
                  certificates anchored on-chain.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  to="/register/institution"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Register Institution</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#142B4A]">
                  Graduates & Students
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Access issued digital credentials, download official QR-embedded PDFs, and share
                  verification links with employers.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  to="/register/student"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Create Student Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#142B4A]">
                  Registry Administrators
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Authorize institution wallet addresses on the smart contract, audit issuance logs,
                  and enforce revocation governance.
                </p>
              </div>
              <div className="mt-6">
                <Link
                  to="/admin/login"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Administrator Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
