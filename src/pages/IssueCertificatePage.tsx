import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Upload, CheckCircle2, Download, ExternalLink } from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout.tsx';
import { CertificatePreviewCard } from '../components/CertificatePreviewCard.tsx';
import { CopyButton } from '../components/CopyButton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, downloadPdfWithAuth } from '../services/api.ts';
import type { Certificate, ChainTxRecord } from '../types/index.ts';

export function IssueCertificatePage() {
  const { token, institution } = useAuth();
  const { showToast } = useToast();

  const [studentName, setStudentName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [department, setDepartment] = useState('');
  const [degree, setDegree] = useState('');
  const [academicSession, setAcademicSession] = useState('2022–2026');
  const [passingYear, setPassingYear] = useState('2026');
  const [certificateType, setCertificateType] = useState('Degree Certificate');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [useOfficialTemplate, setUseOfficialTemplate] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedResult, setIssuedResult] = useState<{
    certificate: Certificate;
    transaction: ChainTxRecord;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError('');

    if (!useOfficialTemplate && !pdfFile) {
      setError('Please upload a valid certificate PDF or select the official academic template.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('studentName', studentName);
      formData.append('studentId', studentId);
      formData.append('studentEmail', studentEmail);
      formData.append('fatherName', fatherName);
      formData.append('motherName', motherName);
      formData.append('department', department);
      formData.append('degree', degree);
      formData.append('academicSession', academicSession);
      formData.append('passingYear', passingYear);
      formData.append('certificateType', certificateType);
      formData.append('issueDate', issueDate);
      formData.append('useOfficialTemplate', String(useOfficialTemplate));
      if (!useOfficialTemplate && pdfFile) {
        formData.append('file', pdfFile);
      }

      const res = await apiRequest<{ certificate: Certificate; transaction: ChainTxRecord }>(
        '/api/certificates/issue',
        {
          method: 'POST',
          body: formData,
        },
        token
      );

      setIssuedResult(res);
      showToast(
        `Certificate ${res.certificate.certificateId} confirmed on blockchain!`,
        'success'
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setIssuedResult(null);
    setStudentName('');
    setStudentId('');
    setStudentEmail('');
    setFatherName('');
    setMotherName('');
    setPdfFile(null);
  };

  return (
    <DashboardLayout
      title="Issue New Certificate"
      breadcrumbs={['Institution', 'Issue Certificate']}
    >
      {institution && institution.approvalStatus !== 'approved' ? (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-6 text-sm text-slate-800">
          Your institution status is currently <strong>{institution.approvalStatus}</strong>. Only
          approved institutions authorized by an administrator can issue certificates on-chain.
        </div>
      ) : issuedResult ? (
        <div className="space-y-6">
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-4 min-w-0">
                <CheckCircle2 className="w-7 h-7 text-[#16A34A] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1.5">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Certificate Issued & Confirmed on Blockchain
                  </h2>
                  <p className="text-sm text-slate-700">
                    Certificate ID:{' '}
                    <span className="font-mono font-semibold text-[#142B4A]">
                      {issuedResult.certificate.certificateId}
                    </span>{' '}
                    · Block #{issuedResult.transaction.blockNumber}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-600">
                    <span className="break-all">Tx: {issuedResult.transaction.txHash}</span>
                    <CopyButton value={issuedResult.transaction.txHash} label="Tx" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-600">
                    <span className="break-all">
                      SHA-256: {issuedResult.certificate.documentHash}
                    </span>
                    <CopyButton value={issuedResult.certificate.documentHash} label="SHA-256" />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadPdfWithAuth(
                      `/api/certificates/${encodeURIComponent(issuedResult.certificate.certificateId)}/download`,
                      `${issuedResult.certificate.certificateId}.pdf`,
                      token
                    ).catch((err) => showToast((err as Error).message, 'error'))
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#142B4A] hover:bg-[#1e3d68] rounded-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>Download QR PDF</span>
                </button>
                <Link
                  to={`/verify/${encodeURIComponent(issuedResult.certificate.certificateId)}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#2563EB] bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <span>Open Verification</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-lg"
                >
                  Issue Another
                </button>
              </div>
            </div>
          </div>

          <CertificatePreviewCard certificate={issuedResult.certificate} />
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 max-w-4xl">
          <h2 className="font-display text-lg font-bold text-[#142B4A]">
            Academic Certificate Details
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Submitting this form validates or generates the PDF, embeds a unique QR verification
            seal, computes its SHA-256 digest, and awaits smart contract confirmation.
          </p>

          {error && (
            <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#DC2626]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Student Full Name *
                </label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  required
                  placeholder="Elena Rostova"
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Student ID *
                </label>
                <input
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  required
                  placeholder="STU-2026-5012"
                  className="w-full h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Student Email (for wallet linking)
                </label>
                <input
                  type="email"
                  value={studentEmail}
                  onChange={(e) => setStudentEmail(e.target.value)}
                  placeholder="elena@university.edu"
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Father's Name (optional)
                </label>
                <input
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Mother's Name (optional)
                </label>
                <input
                  type="text"
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Institution Name
                </label>
                <input
                  type="text"
                  value={institution?.institutionName || ''}
                  disabled
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 text-slate-600 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Department *
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  required
                  placeholder="Electrical & Computer Engineering"
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Degree or Course Name *
                </label>
                <input
                  type="text"
                  value={degree}
                  onChange={(e) => setDegree(e.target.value)}
                  required
                  placeholder="Bachelor of Technology in Computer Science"
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Certificate Type *
                </label>
                <select
                  value={certificateType}
                  onChange={(e) => setCertificateType(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                >
                  <option value="Degree Certificate">Degree Certificate</option>
                  <option value="Provisional Certificate">Provisional Certificate</option>
                  <option value="Academic Transcript">Academic Transcript</option>
                  <option value="Course Completion Diploma">Course Completion Diploma</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Academic Session *
                </label>
                <input
                  type="text"
                  value={academicSession}
                  onChange={(e) => setAcademicSession(e.target.value)}
                  required
                  placeholder="2022–2026"
                  className="w-full h-11 px-3.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Passing Year *
                </label>
                <input
                  type="text"
                  value={passingYear}
                  onChange={(e) => setPassingYear(e.target.value)}
                  required
                  placeholder="2026"
                  className="w-full h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Certificate Issue Date *
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  required
                  className="w-full h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            {/* PDF Source Selection */}
            <div className="pt-2">
              <label className="block text-xs font-medium text-slate-700 mb-2">
                Certificate PDF Source
              </label>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg mb-4">
                <button
                  type="button"
                  onClick={() => setUseOfficialTemplate(true)}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    useOfficialTemplate ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Generate Official Academic PDF
                </button>
                <button
                  type="button"
                  onClick={() => setUseOfficialTemplate(false)}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    !useOfficialTemplate ? 'bg-white text-[#142B4A] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Upload Custom PDF & Embed QR Seal
                </button>
              </div>

              {!useOfficialTemplate && (
                <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-[#2563EB] hover:bg-slate-50/70 transition-colors">
                  <Upload className="w-6 h-6 text-[#2563EB] mb-2" />
                  <span className="text-sm font-medium text-slate-800">
                    {pdfFile ? pdfFile.name : 'Choose PDF file (max 10 MB)'}
                  </span>
                  <span className="text-xs text-slate-500 mt-1">
                    QR verification seal will be stamped onto page 1 before hashing
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  />
                </label>
              )}
            </div>

            <div className="pt-3 flex items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                {submitting
                  ? 'Sealing PDF & Confirming On-Chain...'
                  : 'Issue & Anchor Certificate on Blockchain'}
              </button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
