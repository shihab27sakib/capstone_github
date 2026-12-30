import mongoose, { Schema, type Document } from 'mongoose';

export interface IActivityLog {
  id: string;
  userId: string;
  actorName: string;
  actorRole: string;
  action: string;
  certificateId?: string;
  details: string;
  timestamp: string;
}

export interface IActivityLogDoc extends Omit<IActivityLog, 'id'>, Document {}

const activityLogSchema = new Schema<IActivityLogDoc>(
  {
    userId: { type: String, required: true, index: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    certificateId: { type: String, index: true },
    details: { type: String, required: true },
    timestamp: { type: String, default: () => new Date().toISOString(), index: true },
  },
  { timestamps: false }
);

export const ActivityLogModel =
  mongoose.models.ActivityLog || mongoose.model<IActivityLogDoc>('ActivityLog', activityLogSchema);
