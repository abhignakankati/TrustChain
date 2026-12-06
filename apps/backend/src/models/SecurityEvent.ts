import mongoose, { Schema, Document } from "mongoose";

export type SecuritySeverity = "low" | "medium" | "high" | "critical";
export type SecurityEventType =
  | "access_denied"
  | "login_failure"
  | "step_up_triggered"
  | "revocation"
  | "rate_limit"
  | "policy_updated";

export interface ISecurityEvent extends Document {
  severity: SecuritySeverity;
  type: SecurityEventType;
  actor: string;
  summary: string;
  resourceId?: string;
  timestamp: Date;
}

const securityEventSchema = new Schema<ISecurityEvent>({
  severity: { type: String, enum: ["low", "medium", "high", "critical"], required: true },
  type: {
    type: String,
    enum: ["access_denied", "login_failure", "step_up_triggered", "revocation", "rate_limit", "policy_updated"],
    required: true,
    index: true,
  },
  actor: { type: String, required: true, lowercase: true, index: true },
  summary: { type: String, required: true },
  resourceId: { type: String },
  timestamp: { type: Date, default: Date.now, index: true },
});

export const SecurityEvent = mongoose.model<ISecurityEvent>("SecurityEvent", securityEventSchema);
