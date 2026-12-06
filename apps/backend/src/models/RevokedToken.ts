import mongoose, { Schema, Document } from "mongoose";

export interface IRevokedToken extends Document {
  jti: string;
  address: string;
  expiresAt: Date;
  revokedAt: Date;
}

const revokedTokenSchema = new Schema<IRevokedToken>({
  jti: { type: String, required: true, unique: true },
  address: { type: String, required: true, lowercase: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  revokedAt: { type: Date, default: Date.now },
});

export const RevokedToken = mongoose.model<IRevokedToken>("RevokedToken", revokedTokenSchema);
