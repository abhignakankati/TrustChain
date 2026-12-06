import mongoose, { Schema, Document } from "mongoose";

export type AccessRequestStatus = "Pending" | "Granted" | "Denied";

/**
 * Off-chain index of access requests, populated reactively. Tracks request
 * lifecycle status separately from currentlyGranted, plus optional JIT expiry
 * and computed Zero Trust risk metadata.
 */
export interface IAccessRequestRecord extends Document {
  resourceId: string;
  requester: string;
  status: AccessRequestStatus;
  currentlyGranted: boolean;
  requestedAt: Date;
  decidedAt: Date | null;
  expiresAt?: Date | null;
  durationHours?: number;
  approvedByApprover1?: boolean;
  approvedByApprover2?: boolean;
  riskScore?: number;
  riskSignals?: string[];
}

const accessRequestRecordSchema = new Schema<IAccessRequestRecord>({
  resourceId: { type: String, required: true, index: true },
  requester: { type: String, required: true, lowercase: true, index: true },
  status: { type: String, enum: ["Pending", "Granted", "Denied"], required: true },
  currentlyGranted: { type: Boolean, default: false },
  requestedAt: { type: Date, required: true },
  decidedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  durationHours: { type: Number, default: 24 },
  approvedByApprover1: { type: Boolean, default: false },
  approvedByApprover2: { type: Boolean, default: false },
  riskScore: { type: Number },
  riskSignals: { type: [String], default: undefined },
});

accessRequestRecordSchema.index({ resourceId: 1, requester: 1 }, { unique: true });

export const AccessRequestRecord = mongoose.model<IAccessRequestRecord>(
  "AccessRequestRecord",
  accessRequestRecordSchema
);
