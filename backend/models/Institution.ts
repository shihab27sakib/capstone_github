import mongoose, { Schema, type Document } from 'mongoose';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface IInstitution {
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
  ownerUserId?: string;
  onChainAuthorized: boolean;
  authorizationTxHash?: string;
  createdAt: string;
}

export interface IInstitutionDoc extends Omit<IInstitution, 'id'>, Document {}

const institutionSchema = new Schema<IInstitutionDoc>(
  {
    institutionName: { type: String, required: true, trim: true, maxlength: 160 },
    institutionCode: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    website: { type: String, trim: true },
    registrarName: { type: String, trim: true },
    registrationDocReference: { type: String, trim: true },
    walletAddress: { type: String, required: true, trim: true, index: true },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    rejectionReason: { type: String, trim: true },
    ownerUserId: { type: String, index: true },
    onChainAuthorized: { type: Boolean, default: false },
    authorizationTxHash: { type: String },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { timestamps: false }
);

export const InstitutionModel =
  mongoose.models.Institution || mongoose.model<IInstitutionDoc>('Institution', institutionSchema);
