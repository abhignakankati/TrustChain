import { z } from "zod";

export const IdentityStatusSchema = z.enum(["None", "Pending", "Active", "Suspended", "Revoked"]);
export type IdentityStatus = z.infer<typeof IdentityStatusSchema>;

export const RoleSchema = z.enum(["admin", "issuer", "verifier", "user"]);
export type Role = z.infer<typeof RoleSchema>;

export const SensitivityLevelSchema = z.enum(["Normal", "Sensitive", "Critical"]);
export type SensitivityLevel = z.infer<typeof SensitivityLevelSchema>;

export const AccessRequestStatusSchema = z.enum(["Pending", "Granted", "Denied"]);
export type AccessRequestStatus = z.infer<typeof AccessRequestStatusSchema>;

export const NonceResponseSchema = z.object({
  nonce: z.string().min(1),
});
export type NonceResponse = z.infer<typeof NonceResponseSchema>;

export const VerifyAuthResponseSchema = z.object({
  token: z.string().min(1),
  refreshToken: z.string().min(1).optional(),
  address: z.string().min(1),
});
export type VerifyAuthResponse = z.infer<typeof VerifyAuthResponseSchema>;

export const RegisterIntentRequestSchema = z.object({
  name: z.string().min(2),
  email: z.email(),
  department: z.string().optional(),
});
export type RegisterIntentRequest = z.infer<typeof RegisterIntentRequestSchema>;

export const RegisterIntentResponseSchema = z.object({
  profileId: z.string().min(1),
  offChainRefHash: z.string().min(1),
  status: z.string().min(1),
});
export type RegisterIntentResponse = z.infer<typeof RegisterIntentResponseSchema>;

export const UserProfileSchema = z
  .object({
    _id: z.string(),
    offChainRefHash: z.string().optional(),
    walletAddress: z.string().optional(),
    name: z.string(),
    email: z.string(),
    department: z.string().optional(),
    status: z.string(),
    role: RoleSchema.optional(),
    onChainStatus: IdentityStatusSchema.optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const CredentialClaimSchema = z.object({
  key: z.string(),
  label: z.string(),
  value: z.string(),
  salt: z.string().optional(),
});
export type CredentialClaim = z.infer<typeof CredentialClaimSchema>;

export const CredentialRecordSchema = z
  .object({
    _id: z.string().optional(),
    credentialId: z.string(),
    subject: z.string(),
    issuer: z.string(),
    documentHash: z.string().optional(),
    credentialType: z.string(),
    ipfsHash: z.string(),
    issuedAt: z.string(),
    expiresAt: z.string().nullable(),
    status: z.enum(["Active", "Revoked"]),
    claims: z.array(CredentialClaimSchema).optional(),
    merkleRoot: z.string().optional(),
  })
  .passthrough();
export type CredentialRecord = z.infer<typeof CredentialRecordSchema>;

export const UploadCredentialResponseSchema = z.object({
  ipfsHash: z.string(),
  documentHash: z.string(),
});
export type UploadCredentialResponse = z.infer<typeof UploadCredentialResponseSchema>;

export const RevokeIntentResponseSchema = z.object({
  canRevoke: z.boolean(),
  credentialId: z.string(),
});
export type RevokeIntentResponse = z.infer<typeof RevokeIntentResponseSchema>;

export const ResourceSchema = z
  .object({
    _id: z.string().optional(),
    resourceId: z.string(),
    owner: z.string(),
    sensitivityLevel: SensitivityLevelSchema,
    requiredRole: z.string().optional(),
    requiredAttributeKey: z.string().optional(),
    requiredAttributeValue: z.string().optional(),
    approver1: z.string().optional(),
    approver2: z.string().optional(),
    onChainExists: z.boolean().optional(),
    registeredAt: z.string().optional(),
  })
  .passthrough();
export type Resource = z.infer<typeof ResourceSchema>;

export const AccessRequestSchema = z
  .object({
    _id: z.string().optional(),
    resourceId: z.string(),
    requester: z.string(),
    status: AccessRequestStatusSchema,
    currentlyGranted: z.boolean(),
    requestedAt: z.string().optional(),
    decidedAt: z.string().nullable().optional(),
    expiresAt: z.string().nullable().optional(),
    approvedByApprover1: z.boolean().optional(),
    approvedByApprover2: z.boolean().optional(),
    onChainExists: z.boolean().optional(),
    riskScore: z.number().min(0).max(100).optional(),
    riskSignals: z.array(z.string()).optional(),
  })
  .passthrough();
export type AccessRequest = z.infer<typeof AccessRequestSchema>;

export const DelegationGrantResponseSchema = z.object({
  token: z.string(),
  expiresAt: z.string(),
});
export type DelegationGrantResponse = z.infer<typeof DelegationGrantResponseSchema>;

export const DelegationVerifyResponseSchema = z
  .object({
    valid: z.boolean(),
    credentialType: z.string().optional(),
    issuer: z.string().optional(),
    subject: z.string().optional(),
    issuedAt: z.string().optional(),
    expiresAt: z.string().nullable().optional(),
    documentHash: z.string().optional(),
    merkleRoot: z.string().optional(),
    disclosedClaims: z.array(CredentialClaimSchema).optional(),
    error: z.string().optional(),
  })
  .passthrough();
export type DelegationVerifyResponse = z.infer<typeof DelegationVerifyResponseSchema>;

export const DelegationRecordSchema = z.object({
  id: z.string(),
  credentialId: z.string(),
  credentialType: z.string().optional(),
  grantedBy: z.string(),
  expiresAt: z.string(),
  revoked: z.boolean(),
  createdAt: z.string(),
  tokenPreview: z.string().optional(),
  disclosedClaimKeys: z.array(z.string()).optional(),
});
export type DelegationRecord = z.infer<typeof DelegationRecordSchema>;

export const RiskEvaluationSchema = z.object({
  score: z.number().min(0).max(100),
  decision: z.enum(["Allow", "Step-up", "Deny"]),
  signals: z.array(z.string()),
});
export type RiskEvaluation = z.infer<typeof RiskEvaluationSchema>;

export const AuditLogSchema = z
  .object({
    _id: z.string().optional(),
    contractName: z.string(),
    eventName: z.string(),
    transactionHash: z.string(),
    logIndex: z.number(),
    blockNumber: z.number(),
    actor: z.string().optional(),
    resourceId: z.string().optional(),
    details: z.record(z.string(), z.unknown()).default({}),
    timestamp: z.string(),
  })
  .passthrough();
export type AuditLogEntry = z.infer<typeof AuditLogSchema>;

export const AuditLogsResponseSchema = z.object({
  logs: z.array(AuditLogSchema),
  total: z.number(),
  limit: z.number(),
  skip: z.number(),
});
export type AuditLogsResponse = z.infer<typeof AuditLogsResponseSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(["ok", "degraded", "error"]),
  timestamp: z.string(),
  database: z.object({
    status: z.string(),
  }),
  chain: z.object({
    status: z.enum(["connected", "disconnected"]),
    blockNumber: z.number().optional(),
    error: z.string().optional(),
  }),
  indexerLagBlocks: z.number().optional(),
  apiLatencyMs: z.number().optional(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const SystemStatsSchema = z.object({
  activeIdentities: z.number(),
  credentialsIssued: z.number(),
  resourcesProtected: z.number(),
  auditEventsAnchored: z.number(),
  isDemo: z.boolean().optional(),
});
export type SystemStats = z.infer<typeof SystemStatsSchema>;

export const IntegrityBatchSchema = z.object({
  batchId: z.string(),
  fromBlock: z.number(),
  toBlock: z.number(),
  eventCount: z.number(),
  merkleRoot: z.string(),
  prevBatchHash: z.string(),
  batchHash: z.string(),
  anchoredOnChain: z.boolean(),
  anchorTxHash: z.string().nullable(),
  timestamp: z.string(),
  status: z.enum(["Verified", "Tampered", "Unchecked"]),
  tamperDetail: z.string().optional(),
});
export type IntegrityBatch = z.infer<typeof IntegrityBatchSchema>;

export const SecurityEventSchema = z.object({
  id: z.string(),
  severity: z.enum(["low", "medium", "high", "critical"]),
  type: z.enum(["access_denied", "login_failure", "step_up_triggered", "revocation", "rate_limit"]),
  actor: z.string(),
  summary: z.string(),
  timestamp: z.string(),
  resourceId: z.string().optional(),
});
export type SecurityEvent = z.infer<typeof SecurityEventSchema>;

export const PolicyConfigSchema = z.object({
  allowMaxScore: z.number().min(0).max(100),
  stepUpMaxScore: z.number().min(0).max(100),
  requireStepUpForSensitive: z.boolean(),
  requireStepUpForCritical: z.boolean(),
  requireStepUpForRevocation: z.boolean(),
  maxSessionHours: z.number().min(1).max(720),
});
export type PolicyConfig = z.infer<typeof PolicyConfigSchema>;

export const ActiveSessionSchema = z.object({
  id: z.string(),
  device: z.string(),
  ipHint: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  current: z.boolean(),
});
export type ActiveSession = z.infer<typeof ActiveSessionSchema>;

export const AuditAnalyticsSchema = z.object({
  kpis: z.object({
    pendingUsers: z.number(),
    activeUsers: z.number(),
    totalCredentials: z.number(),
    activeGrants: z.number(),
    totalAuditEvents: z.number(),
  }),
  credentialsOverTime: z.array(z.object({ date: z.string(), count: z.number() })),
  accessByTier: z.array(z.object({ tier: z.string(), count: z.number() })),
  stepUpRate: z.array(z.object({ name: z.string(), value: z.number() })),
  activityHeatmap: z.array(z.object({ day: z.number(), hour: z.number(), count: z.number() })),
});
export type AuditAnalytics = z.infer<typeof AuditAnalyticsSchema>;

export const VerificationEventSchema = z
  .object({
    _id: z.string().optional(),
    credentialId: z.string(),
    credentialType: z.string().optional(),
    valid: z.boolean(),
    error: z.string().optional(),
    verifierAddress: z.string().optional(),
    checkedAt: z.string(),
  })
  .passthrough();
export type VerificationEvent = z.infer<typeof VerificationEventSchema>;
