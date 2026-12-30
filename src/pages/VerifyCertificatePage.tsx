import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldAlert,
  Upload,
  Search,
  QrCode,
  Download,
  FileText,
} from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { CertificatePreviewCard } from '../components/CertificatePreviewCard.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { apiRequest, ApiError } from '../services/api.ts';
import type { VerificationResponse } from '../types/index.ts';

async function computeBrowserSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function VerifyCertificatePage() {
  const { certificateId: routeCertId } = useParams<{ certificateId?: string }>();
  const navigate = useNavigate();

  const [activeMethod, setActiveMethod] = useState<'id' | 'pdf'>('id');
  const [certIdInput, setCertIdInput] = useState(routeCertId || '');
  const [pdfOptionalCertId, setPdfOptionalCertId] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [localPdfHash, setLocalPdfHash] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<VerificationResponse | null>(null);

  const runIdVerification = async (idToVerify: string) => {
    const clean = idToVerify.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<VerificationResponse>(
        `/api/public/verify/${encodeURIComponent(clean)}`
      );
      setResult(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 503 && err.data?.verificationStatus) {
        setResult(err.data as VerificationResponse);
      } else {
        setErrorMsg((err as Error).message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeCertId) {
      setActiveMethod('id');
      setCertIdInput(routeCertId);
      runIdVerification(routeCertId);
    }
  }, [routeCertId]);

  const handleSelectPdfFile = async (file: File | null) => {
    setPdfFile(file);
    setLocalPdfHash('');
    setErrorMsg('');
    if (!file) return;
    try {
      const hash = await computeBrowserSha256(file);
      setLocalPdfHash(hash);
    } catch {
      // SubtleCrypto fallback silently skipped if unavailable
    }
  };

  const handleMethodASubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = certIdInput.trim().toUpperCase();
    if (!clean) {
      setErrorMsg('Please enter a Certificate ID.');
      return;
    }
    if (clean !== routeCertId?.toUpperCase()) {
      navigate(`/verify/${encodeURIComponent(clean)}`);
    } else {
      runIdVerification(clean);
    }
  };

  const handleMethodBSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pdfFile) {
      setErrorMsg('Please select a certificate PDF file to verify.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', pdfFile);
      if (pdfOptionalCertId.trim()) {
        formData.append('certificateId', pdfOptionalCertId.trim().toUpperCase());
      }
      const res = await apiRequest<VerificationResponse>('/api/certificates/verify', {
        method: 'POST',
        body: formData,
      });
      setResult(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 503 && err.data?.verificationStatus) {
        setResult(err.data as VerificationResponse);
      } else {
        setErrorMsg((err as Error).message);
      }
    } finally {
      setLoading(false);
    }
  };

  const renderResultBanner = () => {
    if (!result) return null;

    if (result.verificationStatus === 'AUTHENTIC') {
      return (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-[#16A34A] text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-[#16A34A] uppercase tracking-wider">
                Authentic Document
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                {result.headline}
              </h2>
              <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{result.reason}</p>
            </div>
          </div>
        </div>
      );
    }

    if (result.verificationStatus === 'REVOKED') {
      return (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-[#F59E0B] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-amber-800 uppercase tracking-wider">
                Revoked Document
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                {result.headline}
              </h2>
              <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{result.reason}</p>
            </div>
          </div>
        </div>
      );
    }

    if (result.verificationStatus === 'UNAVAILABLE') {
      return (
        <div className="bg-slate-100 border border-slate-300 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Verification Unavailable
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
                {result.headline}
              </h2>
              <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{result.reason}</p>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-red-50 border border-red-300 rounded-xl p-6">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-[#DC2626] text-white flex items-center justify-center shrink-0">
            <XCircle className="w-6 h-6" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-[#DC2626] uppercase tracking-wider">
              Invalid Document
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              {result.headline}
            </h2>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{result.reason}</p>
          </div>
        </div>
      </div>
    );
  };

  const hashesMatch =
    result?.uploadedHash &&
    (result?.expectedHash || result?.onChain?.documentHash) &&
    result.uploadedHash.toLowerCase() ===
      (result.expectedHash || result.onChain?.documentHash || '').toLowerCase();

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="flex-1 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <p className="text-xs font-medium text-[#2563EB] mb-1.5">
              Public Verification Portal
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#142B4A]">
              Verify Academic Certificate Authenticity
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Every lookup reads directly from the{' '}
              <span className="font-mono text-xs text-slate-800">DocumentVerification</span> smart
              contract. No login or wallet connection is required.
            </p>
          </div>

          {/* Method Switcher */}
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-lg mb-6 gap-1">
              <button
                type="button"
                onClick={() => {
                  setActiveMethod('id');
                  setErrorMsg('');
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeMethod === 'id'
                    ? 'bg-white text-[#142B4A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Method A: Certificate ID / QR Lookup
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveMethod('pdf');
                  setErrorMsg('');
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  activeMethod === 'pdf'
                    ? 'bg-white text-[#142B4A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Method B: PDF Upload & SHA-256 Check
              </button>
            </div>

            {activeMethod === 'id' ? (
              <form onSubmit={handleMethodASubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Certificate Identifier
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={certIdInput}
                        onChange={(e) => setCertIdInput(e.target.value)}
                        placeholder="e.g., CERT-2026-0001 or CERT-2026-0002"
                        className="w-full h-11 pl-10 pr-4 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="h-11 px-6 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {loading ? 'Querying Blockchain...' : 'Verify on Blockchain'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Try sample IDs:</span>
                    <button
                      type="button"
                      onClick={() => navigate('/verify/CERT-2026-0001')}
                      className="font-mono text-[#2563EB] hover:underline"
                    >
                      CERT-2026-0001 (Authentic)
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/verify/CERT-2026-0002')}
                      className="font-mono text-amber-700 hover:underline"
                    >
                      CERT-2026-0002 (Revoked)
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/verify/CERT-9999-FAKE')}
                      className="font-mono text-[#DC2626] hover:underline"
                    >
                      CERT-9999-FAKE (Nonexistent)
                    </button>
                  </div>

                  <Link
                    to="/scan"
                    className="inline-flex items-center gap-1.5 font-medium text-[#142B4A] hover:text-[#2563EB]"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Open Camera QR Scanner</span>
                  </Link>
                </div>
              </form>
            ) : (
              <form onSubmit={handleMethodBSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Upload Certificate PDF (max 10 MB)
                  </label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-[#2563EB] hover:bg-slate-50/70 transition-colors">
                    <Upload className="w-6 h-6 text-[#2563EB] mb-2" />
                    <span className="text-sm font-medium text-slate-800">
                      {pdfFile ? pdfFile.name : 'Select a PDF document to compute SHA-256 hash'}
                    </span>
                    <span className="text-xs text-slate-500 mt-1 text-center">
                      {pdfFile
                        ? `${(pdfFile.size / 1024).toFixed(1)} KB · PDF selected`
                        : 'Any single byte modification will cause a hash mismatch'}
                    </span>
                    {localPdfHash && (
                      <span className="mt-2 font-mono text-[11px] text-[#142B4A] bg-slate-100 px-2.5 py-1 rounded break-all max-w-full">
                        Client SHA-256: {localPdfHash}
                      </span>
                    )}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="sr-only"
                      onChange={(e) => handleSelectPdfFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 items-end">
                  <div className="flex-1 w-full">
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Certificate ID (optional — auto-detected from sealed PDFs)
                    </label>
                    <input
                      type="text"
                      value={pdfOptionalCertId}
                      onChange={(e) => setPdfOptionalCertId(e.target.value)}
                      placeholder="CERT-2026-0001"
                      className="w-full h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || !pdfFile}
                    className="h-11 px-6 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {loading ? 'Hashing & Verifying...' : 'Verify Uploaded PDF'}
                  </button>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 border-t border-slate-100">
                  <span>Download sample PDFs to test Method B:</span>
                  <a
                    href="/api/public/sample-pdf/CERT-2026-0001"
                    className="inline-flex items-center gap-1 text-[#2563EB] font-medium hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CERT-2026-0001.pdf (Authentic)</span>
                  </a>
                  <a
                    href="/api/public/sample-pdf/CERT-2026-0002"
                    className="inline-flex items-center gap-1 text-amber-700 font-medium hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CERT-2026-0002.pdf (Revoked)</span>
                  </a>
                </div>
              </form>
            )}

            {errorMsg && (
              <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#DC2626]">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Verification Result Display */}
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="mt-8 space-y-6"
            >
              {renderResultBanner()}

              {/* Smart Contract Verification Checklist & Cryptographic Proof */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
                  <h3 className="font-display text-base font-bold text-[#142B4A]">
                    Blockchain & Cryptographic Audit Record
                  </h3>
                  {result.onChain?.exists && (
                    <div className="flex flex-wrap items-center gap-2">
                      {result.onChain.issuerAuthorized !== undefined && (
                        <StatusBadge
                          status={result.onChain.issuerAuthorized ? 'confirmed' : 'rejected'}
                          label={
                            result.onChain.issuerAuthorized
                              ? 'Authorized Issuer'
                              : 'Unauthorized Issuer'
                          }
                        />
                      )}
                      {result.uploadedHash && (
                        <StatusBadge
                          status={hashesMatch ? 'confirmed' : 'rejected'}
                          label={hashesMatch ? 'SHA-256 Match' : 'SHA-256 Mismatch'}
                        />
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Certificate ID</div>
                    <div className="font-mono font-medium text-slate-900 mt-0.5">
                      {result.certificateId || 'Not resolved'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Blockchain Network</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {result.network || 'Unavailable'}
                    </div>
                  </div>
                  {result.contractAddress && (
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Smart Contract Address</span>
                        <CopyButton value={result.contractAddress} label="Contract" />
                      </div>
                      <div className="font-mono text-xs text-slate-800 mt-1 break-all">
                        {result.contractAddress}
                      </div>
                    </div>
                  )}
                  {result.uploadedHash && (
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Uploaded PDF SHA-256 Digest</span>
                        <CopyButton value={result.uploadedHash} label="Uploaded Hash" />
                      </div>
                      <div className="font-mono text-xs text-slate-800 mt-1 break-all">
                        {result.uploadedHash}
                      </div>
                    </div>
                  )}
                  {(result.expectedHash || result.onChain?.documentHash) && (
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>On-Chain Stored SHA-256 Digest</span>
                        <CopyButton
                          value={result.expectedHash || result.onChain?.documentHash || ''}
                          label="On-Chain Hash"
                        />
                      </div>
                      <div className="font-mono text-xs text-slate-800 mt-1 break-all">
                        {result.expectedHash || result.onChain?.documentHash}
                      </div>
                    </div>
                  )}
                  {result.onChain?.issuer && result.onChain.exists && (
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Authorized Issuer Wallet</span>
                        <CopyButton value={result.onChain.issuer} label="Issuer" />
                      </div>
                      <div className="font-mono text-xs text-slate-800 mt-1 break-all">
                        {result.onChain.issuer}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Certificate Metadata Preview if available */}
              {result.certificate && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-[#142B4A] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#2563EB]" />
                      <span>Credential Summary</span>
                    </h3>
                    {(result.certificateId === 'CERT-2026-0001' ||
                      result.certificateId === 'CERT-2026-0002') && (
                      <a
                        href={`/api/public/sample-pdf/${encodeURIComponent(result.certificateId)}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Sealed PDF</span>
                      </a>
                    )}
                  </div>
                  <CertificatePreviewCard
                    certificate={{
                      ...result.certificate,
                      status: result.verificationStatus === 'REVOKED' ? 'revoked' : 'issued',
                    }}
                  />
                </div>
              )}
            </motion.div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
