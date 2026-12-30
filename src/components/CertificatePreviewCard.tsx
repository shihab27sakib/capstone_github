import { Download } from 'lucide-react';
import type { Certificate } from '../types/index.ts';
import { StatusBadge } from './StatusBadge.tsx';
import { CopyButton } from './CopyButton.tsx';

interface CertificatePreviewCardProps {
  certificate: Partial<Certificate>;
}

export function CertificatePreviewCard({ certificate }: CertificatePreviewCardProps) {
  const handleDownloadQrPng = () => {
    if (!certificate.qrCodeDataUrl) return;
    const link = document.createElement('a');
    link.href = certificate.qrCodeDataUrl;
    link.download = `${certificate.certificateId || 'certificate'}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="bg-[#FCFBF7] border-2 border-[#142B4A] rounded-xl p-4 sm:p-8 relative shadow-xs">
      <div className="border border-[#B68D40]/60 rounded-lg p-5 sm:p-9 relative">
        {/* Corner geometric accents */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-[#B68D40]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-[#B68D40]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-[#B68D40]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-[#B68D40]"
        />

        {/* Top Institution Masthead */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pb-6 border-b border-[#B68D40]/30">
          <div className="flex items-center gap-4">
            <img
              src="/src/assets/images/academic_seal_crest_1796716574872.jpg"
              alt="Academic Institution Seal"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border-2 border-[#B68D40]/50 shrink-0"
            />
            <div className="text-center sm:text-left">
              <h2 className="font-certificate text-xl sm:text-2xl font-bold text-[#142B4A] tracking-tight">
                {certificate.institutionName || 'Authorized Academic Institution'}
              </h2>
              <p className="text-xs text-slate-600 font-mono mt-0.5">
                Registry Code: {certificate.institutionCode || 'N/A'}
                {certificate.issuerWalletAddress
                  ? ` · Signer ${certificate.issuerWalletAddress.slice(0, 8)}...${certificate.issuerWalletAddress.slice(-4)}`
                  : ''}
              </p>
            </div>
          </div>
          {certificate.status && <StatusBadge status={certificate.status} />}
        </div>

        {/* Central Conferral Typography */}
        <div className="py-8 sm:py-10 text-center space-y-3">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#B68D40] uppercase">
            {certificate.certificateType || 'Academic Certificate'}
          </p>
          <p className="font-certificate italic text-base text-slate-600">
            This is to certify that
          </p>
          <h3 className="font-certificate text-3xl sm:text-4xl font-bold text-[#0F172A] tracking-tight">
            {certificate.studentName}
          </h3>
          <p className="text-xs font-mono text-slate-600">
            Student ID: {certificate.studentId}
            {certificate.fatherName ? ` · Son/Daughter of ${certificate.fatherName}` : ''}
            {certificate.motherName ? ` & ${certificate.motherName}` : ''}
          </p>
          <p className="font-certificate text-base sm:text-lg text-slate-700 max-w-2xl mx-auto pt-2 leading-relaxed">
            having fulfilled all academic and examination requirements in the Department of{' '}
            <span className="font-semibold text-[#142B4A]">{certificate.department}</span>, has been
            awarded the credential of
          </p>
          <p className="font-certificate text-2xl sm:text-[26px] font-bold text-[#2563EB] pt-1">
            {certificate.degree}
          </p>
          <div className="pt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>Session {certificate.academicSession}</span>
            <span aria-hidden="true">·</span>
            <span>Class of {certificate.passingYear}</span>
            <span aria-hidden="true">·</span>
            <span>Issued {certificate.issueDate}</span>
          </div>
        </div>

        {/* Bottom Verification & Signatory Strip */}
        <div className="pt-6 border-t border-[#B68D40]/30 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-3 w-full md:w-auto">
            <div className="border-t border-[#142B4A] pt-1.5 w-56 mx-auto md:mx-0">
              <div className="text-xs font-semibold text-[#142B4A]">
                Controller of Examinations / Registrar
              </div>
              <div className="text-[11px] text-slate-500">
                Digitally Sealed · {certificate.institutionCode || 'Registry'}
              </div>
            </div>

            <div className="space-y-1 text-xs text-slate-600 bg-white/80 border border-slate-200 rounded-lg p-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-slate-800">
                <span>
                  ID: <strong className="text-[#142B4A]">{certificate.certificateId}</strong>
                </span>
                {certificate.certificateId && (
                  <CopyButton
                    value={certificate.certificateId}
                    label="ID"
                    className="no-print"
                  />
                )}
              </div>
              {certificate.documentHash && (
                <div className="font-mono text-[11px] text-slate-500 break-all">
                  SHA-256: {certificate.documentHash}
                </div>
              )}
              {certificate.transactionHash && (
                <div className="font-mono text-[11px] text-slate-500 break-all">
                  Tx Hash: {certificate.transactionHash}
                </div>
              )}
            </div>
          </div>

          {certificate.qrCodeDataUrl && (
            <div className="flex flex-col items-center bg-white border border-slate-200 rounded-lg p-3 shrink-0">
              <img
                src={certificate.qrCodeDataUrl}
                alt={`QR verification code for ${certificate.certificateId}`}
                className="w-28 h-28"
              />
              <span className="mt-1.5 text-[10px] font-semibold tracking-wider text-[#142B4A] uppercase">
                Scan to Verify
              </span>
              <div className="mt-2 flex items-center gap-1.5 no-print">
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <Download className="w-3 h-3" />
                  <span>PNG</span>
                </button>
                {certificate.qrVerificationUrl && (
                  <CopyButton value={certificate.qrVerificationUrl} label="URL" />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
