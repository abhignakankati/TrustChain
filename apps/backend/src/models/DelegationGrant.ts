import mongoose, { Schema, Document } from "mongoose";

export interface IDelegationGrant extends Document {
  credentialId: string;
  grantedBy: string;
  tokenHash: string;
  expiresAt: Date;
  revoked: boolean;
  disclosedClaimKeys?: string[];
  createdAt: Date;
}

const delegationGrantSchema = new Schema<IDelegationGrant>({
  credentialId: { type: String, required: true, index: true },
  grantedBy: { type: String, required: true, lowercase: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revoked: { type: Boolean, default: false },
  disclosedClaimKeys: { type: [String], default: undefined },
  createdAt: { type: Date, default: Date.now },
});

export const DelegationGrant = mongoose.model<IDelegationGrant>("DelegationGrant", delegationGrantSchema);
