import mongoose, { Schema, type Document } from 'mongoose';

export type CertificateStatus = 'issued' | 'revoked';

export interface ICertificate {
  id: string;
  certificateId: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  fatherName?: string;
  motherName?: string;
  institutionId: string;
  institutionName: string;
  institutionCode: string;
  certificateType: string;
  department: string;
  degree: string;
  academicSession: string;
  passingYear: string;
  documentHash: string;
  originalUploadHash?: string;
  fileReference: string;
  ipfsCid?: string;
  transactionHash: string;
  blockNumber: number;
  issuerWalletAddress: string;
  qrVerificationUrl: string;
  qrCodeDataUrl: string;
  status: CertificateStatus;
  issueDate: string;
  revokedAt?: string;
  revocationReason?: string;
  verificationCount: number;
  createdAt: string;
}

export interface ICertificateDoc extends Omit<ICertificate, 'id'>, Document {}

const certificateSchema = new Schema<ICertificateDoc>(
  {
    certificateId: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    studentId: { type: String, required: true, trim: true, index: true },
    studentName: { type: String, required: true, trim: true },
    studentEmail: { type: String, lowercase: true, trim: true, index: true },
    fatherName: { type: String, trim: true },
    motherName: { type: String, trim: true },
    institutionId: { type: String, required: true, index: true },
    institutionName: { type: String, required: true, trim: true },
    institutionCode: { type: String, required: true, trim: true },
    certificateType: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    degree: { type: String, required: true, trim: true },
    academicSession: { type: String, required: true, trim: true },
    passingYear: { type: String, required: true, trim: true },
    documentHash: { type: String, required: true, index: true },
    originalUploadHash: { type: String },
    fileReference: { type: String, required: true },
    ipfsCid: { type: String },
    transactionHash: { type: String, required: true, index: true },
    blockNumber: { type: Number, required: true },
    issuerWalletAddress: { type: String, required: true },
    qrVerificationUrl: { type: String, required: true },
    qrCodeDataUrl: { type: String, required: true },
    status: { type: String, enum: ['issued', 'revoked'], default: 'issued', index: true },
    issueDate: { type: String, required: true },
    revokedAt: { type: String },
    revocationReason: { type: String },
    verificationCount: { type: Number, default: 0 },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { timestamps: false }
);

export const CertificateModel =
  mongoose.models.Certificate || mongoose.model<ICertificateDoc>('Certificate', certificateSchema);
