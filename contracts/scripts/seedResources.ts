import { ethers } from "hardhat";
import dotenv from "dotenv";
import path from "path";

/**
 * Registers demo resources across Normal, Sensitive, and Critical tiers
 * (admin = Hardhat account #0). Safe to re-run (skips already-registered ids).
 * Usage: [ACCESS_ADDRESS=0x..] [APPROVER=0x..] [APPROVER2=0x..] npx hardhat run scripts/seedResources.ts --network localhost
 */
async function main() {
  dotenv.config({ path: path.resolve(__dirname, "../../apps/backend/.env") });

  const signers = await ethers.getSigners();
  const ACCESS_ADDRESS = process.env.ACCESS_ADDRESS || process.env.ACCESS_CONTROL_CONTRACT_ADDRESS;
  const APPROVER = process.env.APPROVER || signers[1]?.address;
  const APPROVER2 = process.env.APPROVER2;

  if (!ACCESS_ADDRESS || !APPROVER) throw new Error("Set ACCESS_ADDRESS (or ACCESS_CONTROL_CONTRACT_ADDRESS) and APPROVER");

  const admin = signers[0];
  const fallbackSecondApprover =
    APPROVER.toLowerCase() !== admin.address.toLowerCase() ? admin.address : signers[2]?.address ?? admin.address;
  const secondApprover = APPROVER2 || fallbackSecondApprover;

  const access = await ethers.getContractAt("AccessControlContract", ACCESS_ADDRESS);
  const zero = ethers.ZeroHash;
  const none = ethers.ZeroAddress;
  const issuerRole = ethers.keccak256(ethers.toUtf8Bytes("ISSUER_ROLE"));
  const clearanceKey = ethers.keccak256(ethers.toUtf8Bytes("clearance"));
  const topSecretVal = ethers.keccak256(ethers.toUtf8Bytes("top-secret"));

  const demo: Array<{
    name: string;
    level: number;
    requiredRole: string;
    attrKey: string;
    attrVal: string;
    approver1: string;
    approver2: string;
  }> = [
    { name: "Public Wiki", level: 0, requiredRole: zero, attrKey: zero, attrVal: zero, approver1: none, approver2: none },
    { name: "Campus Portal", level: 0, requiredRole: zero, attrKey: zero, attrVal: zero, approver1: none, approver2: none },
    { name: "HR Records", level: 1, requiredRole: zero, attrKey: zero, attrVal: zero, approver1: APPROVER, approver2: none },
    { name: "Issuer Console Docs", level: 1, requiredRole: issuerRole, attrKey: zero, attrVal: zero, approver1: APPROVER, approver2: none },
    { name: "Finance Vault", level: 2, requiredRole: zero, attrKey: zero, attrVal: zero, approver1: APPROVER, approver2: secondApprover },
    { name: "Root Security Keys", level: 2, requiredRole: zero, attrKey: clearanceKey, attrVal: topSecretVal, approver1: APPROVER, approver2: secondApprover },
  ];

  for (const item of demo) {
    const id = ethers.encodeBytes32String(item.name);
    try {
      await access.getResource(id);
      console.log(`Skipped "${item.name}" (already registered)`);
      continue;
    } catch {
      // Resource does not exist yet
    }

    const tx = await access.registerResource(
      id,
      admin.address,
      item.level,
      item.requiredRole,
      item.attrKey,
      item.attrVal,
      item.approver1,
      item.approver2
    );
    await tx.wait();
    console.log(`Registered "${item.name}" (tier ${item.level})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
