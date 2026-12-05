import mongoose, { Schema, Document } from "mongoose";

export interface IRefreshToken extends Document {
  tokenHash: string;
  familyId: string;
  address: string;
  used: boolean;
  revoked: boolean;
  expiresAt: Date;
  createdAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshToken>({
  tokenHash: { type: String, required: true, unique: true },
  familyId: { type: String, required: true, index: true },
  address: { type: String, required: true, lowercase: true, index: true },
  used: { type: Boolean, default: false },
  revoked: { type: Boolean, default: false },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  createdAt: { type: Date, default: Date.now },
});

export const RefreshToken = mongoose.model<IRefreshToken>("RefreshToken", refreshTokenSchema);
