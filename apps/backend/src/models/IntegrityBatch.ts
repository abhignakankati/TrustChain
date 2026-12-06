import mongoose, { Schema, Document } from "mongoose";

export interface IIntegrityBatch extends Document {
  batchId: string;
  fromBlock: number;
  toBlock: number;
  eventCount: number;
  merkleRoot: string;
  prevBatchHash: string;
  batchHash: string;
  anchoredOnChain: boolean;
  anchorTxHash: string | null;
  timestamp: Date;
  status: "Verified" | "Tampered" | "Unchecked";
  tamperDetail?: string;
}

const integrityBatchSchema = new Schema<IIntegrityBatch>({
  batchId: { type: String, required: true, unique: true },
  fromBlock: { type: Number, required: true },
  toBlock: { type: Number, required: true },
  eventCount: { type: Number, required: true },
  merkleRoot: { type: String, required: true },
  prevBatchHash: { type: String, required: true },
  batchHash: { type: String, required: true },
  anchoredOnChain: { type: Boolean, default: false },
  anchorTxHash: { type: String, default: null },
  timestamp: { type: Date, default: Date.now },
  status: { type: String, enum: ["Verified", "Tampered", "Unchecked"], default: "Unchecked" },
  tamperDetail: { type: String },
});

export const IntegrityBatch = mongoose.model<IIntegrityBatch>("IntegrityBatch", integrityBatchSchema);
