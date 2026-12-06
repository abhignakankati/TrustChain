import { createHash } from "crypto";
import mongoose from "mongoose";
import { ethers } from "ethers";
import { env } from "../config/env.js";
import { connectDatabase } from "../config/database.js";
import { loadAbi, runBackfill } from "../services/blockchainListener.js";
import { UserProfile } from "../models/UserProfile.js";
import { CredentialRecord } from "../models/CredentialRecord.js";
import { AccessRequestRecord } from "../models/AccessRequestRecord.js";
import { PolicyConfig } from "../models/PolicyConfig.js";
import { SecurityEvent } from "../models/SecurityEvent.js";
import { createDelegationGrant } from "../services/delegationService.js";
import { anchorLatestAuditBatch } from "../services/securityService.js";

function sha256Hex(text: string): string {
  return "0x" + createHash("sha256").update(text).digest("hex");
}

function computeClaimsRoot(claims: Array<{ key: string; value: string }>): string {
  let layer = claims.map((c) => sha256Hex(`${c.key}:${c.value}`));
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(sha256Hex(`${layer[i]}${layer[i + 1] ?? layer[i]}`));
    }
    layer = next;
  }
  return layer[0];
}

async function main() {
  await connectDatabase();

  const rpc = new ethers.JsonRpcProvider(env.RPC_URL);
  try {
    await rpc.getBlockNumber();
  } catch {
    console.error(`Cannot reach Hardhat RPC at ${env.RPC_URL}. Start Hardhat node first.`);
    process.exit(1);
  }

  const signers = await Promise.all(Array.from({ length: 8 }, (_, i) => rpc.getSigner(i)));
  const addresses = await Promise.all(signers.map((s) => s.getAddress()));
  const [admin, issuer, verifier, approver1, approver2, alice, marcus, jordan] = signers;
  const [adminAddr, issuerAddr, verifierAddr, app1Addr, app2Addr, aliceAddr, marcusAddr, jordanAddr] = addresses;

  const identityAbi = loadAbi("IdentityContract.json");
  const credAbi = loadAbi("CredentialContract.json");
  const accessAbi = loadAbi("AccessControlContract.json");

  const identityRead = new ethers.Contract(env.IDENTITY_CONTRACT_ADDRESS, identityAbi, rpc);
  const credRead = new ethers.Contract(env.CREDENTIAL_CONTRACT_ADDRESS, credAbi, rpc);
  const accessRead = new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, accessAbi, rpc);

  const accounts = [
    { signer: admin, address: adminAddr, name: "Dr. Elena Vance", email: "admin@trustchain.local", dept: "Security Governance", targetStatus: "Active", role: "ADMIN_ROLE" as const },
    { signer: issuer, address: issuerAddr, name: "Registrar Office", email: "issuer@trustchain.local", dept: "Academic Records", targetStatus: "Active", role: "ISSUER_ROLE" as const },
    { signer: verifier, address: verifierAddr, name: "Compliance Verifier", email: "verifier@trustchain.local", dept: "External Audit", targetStatus: "Active", role: "VERIFIER_ROLE" as const },
    { signer: approver1, address: app1Addr, name: "Priya Nair", email: "approver1@trustchain.local", dept: "InfoSec", targetStatus: "Active", role: null },
    { signer: approver2, address: app2Addr, name: "David Kim", email: "approver2@trustchain.local", dept: "Treasury", targetStatus: "Active", role: null },
    { signer: alice, address: aliceAddr, name: "Alice Mercer", email: "alice@trustchain.local", dept: "Computer Science", targetStatus: "Active", role: null },
    { signer: marcus, address: marcusAddr, name: "Marcus Chen", email: "marcus@trustchain.local", dept: "Cryptography Lab", targetStatus: "Pending", role: null },
    { signer: jordan, address: jordanAddr, name: "Jordan Blake", email: "jordan@trustchain.local", dept: "Operations", targetStatus: "Suspended", role: null },
  ];

  // 1. Register, approve/suspend, and grant roles on IdentityContract + upsert profiles
  for (const acc of accounts) {
    const profileId = new mongoose.Types.ObjectId();
    const existingProfile = await UserProfile.findOne({ walletAddress: acc.address.toLowerCase() });
    const refHash =
      existingProfile?.offChainRefHash ??
      ethers.keccak256(ethers.toUtf8Bytes(profileId.toString() + env.SERVER_SALT));

    const onChain = await identityRead.getIdentity(acc.address);
    const statusNum = Number(onChain.status); // 0=None, 1=Pending, 2=Active, 3=Suspended, 4=Revoked

    if (statusNum === 0) {
      const idAsUser = new ethers.Contract(env.IDENTITY_CONTRACT_ADDRESS, identityAbi, acc.signer);
      await (await idAsUser.registerIdentity(refHash)).wait();
    }

    const idAsAdmin = new ethers.Contract(env.IDENTITY_CONTRACT_ADDRESS, identityAbi, admin);
    const refreshed = await identityRead.getIdentity(acc.address);
    const curStatus = Number(refreshed.status);

    if (acc.targetStatus === "Active" && curStatus === 1) {
      await (await idAsAdmin.approveIdentity(acc.address)).wait();
    } else if (acc.targetStatus === "Active" && curStatus === 3) {
      await (await idAsAdmin.reactivateIdentity(acc.address)).wait();
    } else if (acc.targetStatus === "Suspended") {
      if (curStatus === 1) await (await idAsAdmin.approveIdentity(acc.address)).wait();
      const postApprove = Number((await identityRead.getIdentity(acc.address)).status);
      if (postApprove === 2) await (await idAsAdmin.suspendIdentity(acc.address)).wait();
    }

    if (acc.role) {
      const roleHash = await identityRead[acc.role]();
      const has = await identityRead.hasRole(roleHash, acc.address);
      if (!has) {
        await (await idAsAdmin.grantIdentityRole(acc.address, roleHash)).wait();
      }
    }

    const dbStatus =
      acc.targetStatus === "Pending" ? "PendingApproval" : acc.targetStatus === "Suspended" ? "Suspended" : "Active";

    await UserProfile.findOneAndUpdate(
      { walletAddress: acc.address.toLowerCase() },
      {
        $set: {
          name: acc.name,
          email: acc.email,
          department: acc.dept,
          status: dbStatus,
        },
        $setOnInsert: {
          _id: profileId,
          offChainRefHash: refHash,
          walletAddress: acc.address.toLowerCase(),
        },
      },
      { upsert: true }
    );
  }

  // 2. Issue demo credentials (valid, expiring soon, revoked)
  const credAsIssuer = new ethers.Contract(env.CREDENTIAL_CONTRACT_ADDRESS, credAbi, issuer);
  const existingCreds: string[] = await credRead.getCredentialsBySubject(aliceAddr);

  const demoSpecs = [
    {
      type: "B.Tech Computer Science Degree",
      docHash: sha256Hex("trustchain-demo-degree-v1"),
      ipfsHash: "QmDemoDegreeTrustChain01",
      expiresAt: Math.floor(Date.now() / 1000) + 365 * 86400,
      revoke: false,
      claims: [
        { key: "fullName", label: "Full Name", value: "Alice Mercer" },
        { key: "degree", label: "Degree", value: "B.Tech Computer Science" },
        { key: "honors", label: "Honors", value: "First Class with Distinction" },
        { key: "gpa", label: "CGPA", value: "9.24 / 10.0" },
      ],
    },
    {
      type: "Zero Trust Security Clearance",
      docHash: sha256Hex("trustchain-demo-clearance-v1"),
      ipfsHash: "QmDemoClearanceTrustChain02",
      expiresAt: Math.floor(Date.now() / 1000) + 3 * 86400,
      revoke: false,
      claims: [
        { key: "clearance", label: "Clearance Tier", value: "top-secret" },
        { key: "department", label: "Department", value: "Computer Science" },
      ],
    },
    {
      type: "Temporary Lab Access Pass",
      docHash: sha256Hex("trustchain-demo-labpass-v1"),
      ipfsHash: "QmDemoLabPassTrustChain03",
      expiresAt: Math.floor(Date.now() / 1000) + 30 * 86400,
      revoke: true,
      claims: [{ key: "lab", label: "Laboratory", value: "Cryptography Lab B" }],
    },
  ];

  if (existingCreds.length === 0) {
    for (const spec of demoSpecs) {
      const tx = await credAsIssuer.issueCredential(
        aliceAddr,
        spec.docHash,
        spec.type,
        spec.ipfsHash,
        spec.expiresAt
      );
      await tx.wait();
    }
  }

  await runBackfill();

  const updatedIds: string[] = await credRead.getCredentialsBySubject(aliceAddr);
  for (let i = 0; i < Math.min(updatedIds.length, demoSpecs.length); i++) {
    const cid = updatedIds[i];
    const spec = demoSpecs[i];
    if (spec.revoke) {
      const valid = await credRead.isValid(cid);
      if (valid) {
        await (await credAsIssuer.revokeCredential(cid)).wait();
      }
    }
    await CredentialRecord.findOneAndUpdate(
      { credentialId: cid },
      { $set: { claims: spec.claims, merkleRoot: computeClaimsRoot(spec.claims) } }
    );
  }

  // Create one active delegation grant for Alice's Degree credential
  let sampleVerifyUrl = "";
  if (updatedIds[0]) {
    const grant = await createDelegationGrant(updatedIds[0], aliceAddr.toLowerCase(), 72, ["fullName", "degree"]);
    sampleVerifyUrl = `/verify/${grant.token}`;
  }

  // 3. Register Normal, Sensitive, and Critical resources + ABAC attribute
  const accessAsAdmin = new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, accessAbi, admin);
  const accessAsAlice = new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, accessAbi, alice);
  const accessAsApp1 = new ethers.Contract(env.ACCESS_CONTROL_CONTRACT_ADDRESS, accessAbi, approver1);

  const clearanceKey = ethers.keccak256(ethers.toUtf8Bytes("clearance"));
  const topSecretVal = ethers.keccak256(ethers.toUtf8Bytes("top-secret"));
  await (await accessAsAdmin.setAttribute(aliceAddr, clearanceKey, topSecretVal)).wait();

  const resources = [
    { name: "Campus Knowledge Base", level: 0, a1: ethers.ZeroAddress, a2: ethers.ZeroAddress, key: ethers.ZeroHash, val: ethers.ZeroHash },
    { name: "HR & Transcripts API", level: 1, a1: app1Addr, a2: ethers.ZeroAddress, key: clearanceKey, val: topSecretVal },
    { name: "Treasury Key Vault", level: 2, a1: app1Addr, a2: app2Addr, key: ethers.ZeroHash, val: ethers.ZeroHash },
  ];

  for (const res of resources) {
    const resId = ethers.encodeBytes32String(res.name);
    try {
      await accessRead.getResource(resId);
    } catch {
      await (
        await accessAsAdmin.registerResource(
          resId,
          adminAddr,
          res.level,
          ethers.ZeroHash,
          res.key,
          res.val,
          res.a1,
          res.a2
        )
      ).wait();
    }
  }

  // Submit & process access requests for Alice across all 3 tiers
  const wikiId = ethers.encodeBytes32String("Campus Knowledge Base");
  const hrId = ethers.encodeBytes32String("HR & Transcripts API");
  const vaultId = ethers.encodeBytes32String("Treasury Key Vault");

  if (!(await accessRead.hasAccess(aliceAddr, wikiId))) {
    await (await accessAsAlice.requestAccess(wikiId)).wait();
  }
  if (!(await accessRead.hasAccess(aliceAddr, hrId))) {
    await (await accessAsAlice.requestAccess(hrId)).wait();
    await (await accessAsApp1.approveAccess(hrId, aliceAddr)).wait();
  }
  const vaultReq = await accessRead.getAccessRequest(vaultId, aliceAddr);
  if (Number(vaultReq.status) === 0) {
    await (await accessAsAlice.requestAccess(vaultId)).wait();
    await (await accessAsApp1.approveAccess(vaultId, aliceAddr)).wait(); // 1 of 2 approvers -> stays Pending!
  }

  await runBackfill();

  await AccessRequestRecord.findOneAndUpdate(
    { resourceId: hrId, requester: aliceAddr.toLowerCase() },
    {
      $set: {
        expiresAt: new Date(Date.now() + 10 * 60_000),
        riskScore: 38,
        riskSignals: ["Sensitive resource tier (+26)", "ABAC clearance matched"],
      },
    }
  );
  await AccessRequestRecord.findOneAndUpdate(
    { resourceId: vaultId, requester: aliceAddr.toLowerCase() },
    {
      $set: {
        approvedByApprover1: true,
        approvedByApprover2: false,
        riskScore: 60,
        riskSignals: ["Critical resource tier (+48)", "1 of 2 approvers confirmed"],
      },
    }
  );

  // 4. Policy, Integrity Batch, and Security Events
  await PolicyConfig.findOneAndUpdate(
    { key: "default" },
    { $setOnInsert: { key: "default", allowMaxScore: 35, stepUpMaxScore: 70 } },
    { upsert: true }
  );
  await anchorLatestAuditBatch();

  const existingSec = await SecurityEvent.countDocuments();
  if (existingSec === 0) {
    await SecurityEvent.create([
      {
        severity: "high",
        type: "access_denied",
        actor: jordanAddr.toLowerCase(),
        summary: "Denied access attempt from Suspended identity",
        resourceId: vaultId,
      },
      {
        severity: "medium",
        type: "step_up_triggered",
        actor: adminAddr.toLowerCase(),
        summary: "Step-up signature requested for identity suspension",
      },
    ]);
  }

  console.log("\nTrustChain Demo Accounts (Hardhat local network):");
  console.table(
    accounts.map((a, idx) => ({
      Account: `#${idx}`,
      Name: a.name,
      Role: a.role ?? (idx === 3 || idx === 4 ? "Approver" : "Member"),
      Status: a.targetStatus,
      Address: a.address,
    }))
  );
  if (sampleVerifyUrl) {
    console.log(`Sample delegation verification path: ${sampleVerifyUrl}`);
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("seed:demo failed:", err);
  process.exit(1);
});
