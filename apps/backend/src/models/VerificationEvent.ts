import mongoose, { Schema, Document } from "mongoose";

export interface IVerificationEvent extends Document {
  credentialId: string;
  credentialType?: string;
  valid: boolean;
  error?: string;
  verifierAddress?: string;
  checkedAt: Date;
}

const verificationEventSchema = new Schema<IVerificationEvent>({
  credentialId: { type: String, required: true, index: true },
  credentialType: { type: String },
  valid: { type: Boolean, required: true },
  error: { type: String },
  verifierAddress: { type: String, lowercase: true },
  checkedAt: { type: Date, default: Date.now, index: true },
});

export const VerificationEvent = mongoose.model<IVerificationEvent>("VerificationEvent", verificationEventSchema);
