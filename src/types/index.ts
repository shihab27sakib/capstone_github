export type UserRole = 'admin' | 'institution' | 'student';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type CertificateStatus = 'issued' | 'revoked';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  studentId?: string;
  institutionId?: string;
  department?: string;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface Institution {
  id: string;
  institutionName: string;
  institutionCode: string;
  email: string;
  address: string;
  website?: string;
  registrarName?: string;
  registrationDocReference?: string;
  walletAddress: string;
  approvalStatus: ApprovalStatus;
  rejectionReason?: string;
  onChainAuthorized: boolean;
  authorizationTxHash?: string;
  createdAt: string;
}

export interface Certificate {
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

export interface ChainTxRecord {
  txHash: string;
  blockNumber: number;
  method: string;
  from: string;
  to: string;
  gasUsed: string;
  status: 'confirmed' | 'reverted';
  timestamp: string;
  certificateId?: string;
  details: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  actorName: string;
  actorRole: string;
  action: string;
  certificateId?: string;
  details: string;
  timestamp: string;
}

export type VerificationOutcome = 'AUTHENTIC' | 'INVALID' | 'REVOKED' | 'UNAVAILABLE';

export interface VerificationResponse {
  verificationStatus: VerificationOutcome;
  headline: string;
  reason: string;
  certificateId?: string;
  uploadedHash?: string;
  expectedHash?: string;
  blockchainChecked: boolean;
  network?: string;
  contractAddress?: string;
  onChain?: {
    certificateId: string;
    documentHash: string;
    issuer: string;
    issuedAt: number;
    exists: boolean;
    revoked: boolean;
    revokedAt: number;
    revocationReason: string;
    issuerAuthorized?: boolean;
  };
  certificate?: Partial<Certificate> | null;
  error?: string;
}
