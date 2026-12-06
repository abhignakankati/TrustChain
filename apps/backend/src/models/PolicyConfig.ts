import mongoose, { Schema, Document } from "mongoose";

export interface IPolicyConfig extends Document {
  key: string;
  allowMaxScore: number;
  stepUpMaxScore: number;
  requireStepUpForSensitive: boolean;
  requireStepUpForCritical: boolean;
  requireStepUpForRevocation: boolean;
  maxSessionHours: number;
  updatedBy?: string;
  updatedAt: Date;
}

const policyConfigSchema = new Schema<IPolicyConfig>({
  key: { type: String, required: true, unique: true, default: "default" },
  allowMaxScore: { type: Number, default: 35, min: 0, max: 100 },
  stepUpMaxScore: { type: Number, default: 70, min: 0, max: 100 },
  requireStepUpForSensitive: { type: Boolean, default: true },
  requireStepUpForCritical: { type: Boolean, default: true },
  requireStepUpForRevocation: { type: Boolean, default: true },
  maxSessionHours: { type: Number, default: 24, min: 1, max: 720 },
  updatedBy: { type: String, lowercase: true },
  updatedAt: { type: Date, default: Date.now },
});

export const PolicyConfig = mongoose.model<IPolicyConfig>("PolicyConfig", policyConfigSchema);
