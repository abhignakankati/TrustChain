import mongoose, { Schema, Document } from "mongoose";

export type CredentialRecordStatus = "Active" | "Revoked";

export interface CredentialClaimItem {
  key: string;
  label: string;
  value: string;
  salt?: string;
}

/**
 * Off-chain index of on-chain credentials, populated reactively by the
 * blockchain listener. Exists purely for fast querying without re-reading
 * the chain on every request - CredentialContract remains the source of truth.
 */
export interface ICredentialRecord extends Document {
  credentialId: string;
  subject: string;
  issuer: string;
  documentHash: string;
  credentialType: string;
  ipfsHash: string;
  issuedAt: Date;
  expiresAt: Date | null;
  status: CredentialRecordStatus;
  claims?: CredentialClaimItem[];
  merkleRoot?: string;
}

const credentialClaimSchema = new Schema<CredentialClaimItem>(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    value: { type: String, required: true },
    salt: { type: String },
  },
  { _id: false }
);

const credentialRecordSchema = new Schema<ICredentialRecord>({
  credentialId: { type: String, required: true, unique: true },
  subject: { type: String, required: true, lowercase: true, index: true },
  issuer: { type: String, required: true, lowercase: true, index: true },
  documentHash: { type: String, required: true },
  credentialType: { type: String, required: true },
  ipfsHash: { type: String, required: true },
  issuedAt: { type: Date, required: true },
  expiresAt: { type: Date, default: null },
  status: { type: String, enum: ["Active", "Revoked"], default: "Active" },
  claims: { type: [credentialClaimSchema], default: [] },
  merkleRoot: { type: String },
});

export const CredentialRecord = mongoose.model<ICredentialRecord>("CredentialRecord", credentialRecordSchema);
