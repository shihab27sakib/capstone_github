import mongoose, { Schema, type Document } from 'mongoose';

export type UserRole = 'admin' | 'institution' | 'student';

export interface IUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  studentId?: string;
  institutionId?: string;
  department?: string;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface IUserDoc extends Omit<IUser, 'id'>, Document {}

const userSchema = new Schema<IUserDoc>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'institution', 'student'], required: true, index: true },
    studentId: { type: String, trim: true, index: true },
    institutionId: { type: String, trim: true, index: true },
    department: { type: String, trim: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { timestamps: false }
);

export const UserModel = mongoose.models.User || mongoose.model<IUserDoc>('User', userSchema);
