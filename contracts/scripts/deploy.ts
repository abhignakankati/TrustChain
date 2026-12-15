import { existsSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { ethers, network } from "hardhat";

function updateEnvAddresses(filePath: string, updates: Record<string, string>) {
  if (!existsSync(filePath)) return false;
  let content = readFileSync(filePath, "utf8");
  for (const [key, val] of Object.entries(updates)) {
    const regex = new RegExp(`^${key}=.*$`, "m");
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${val}`);
    } else {
      content = `${content.trimEnd()}\n${key}=${val}\n`;
    }
  }
  writeFileSync(filePath, content, "utf8");
  return true;
}

/**
 * Deploys IdentityContract, then CredentialContract and AccessControlContract,
 * both wired to it. Run with: npx hardhat run scripts/deploy.ts --network <network>
 */
async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "ETH\n");

  // 1. Deploy IdentityContract
  const IdentityContractFactory = await ethers.getContractFactory("IdentityContract");
  const identityContract = await IdentityContractFactory.deploy();
  await identityContract.waitForDeployment();
  const identityAddress = await identityContract.getAddress();
  console.log("✅ IdentityContract deployed to:", identityAddress);

  // Bootstrap deployer's own identity so Zero Trust active-identity checks pass for admin
  if (!(await identityContract.isActive(deployer.address))) {
    const adminRefHash = ethers.keccak256(ethers.toUtf8Bytes("bootstrap-admin"));
    await (await identityContract.registerIdentity(adminRefHash)).wait();
    await (await identityContract.approveIdentity(deployer.address)).wait();
    console.log("✅ Bootstrap admin identity registered and approved:", deployer.address);
  }

  // 2. Deploy CredentialContract, pointing at IdentityContract
  const CredentialContractFactory = await ethers.getContractFactory("CredentialContract");
  const credentialContract = await CredentialContractFactory.deploy(identityAddress);
  await credentialContract.waitForDeployment();
  const credentialAddress = await credentialContract.getAddress();
  console.log("✅ CredentialContract deployed to:", credentialAddress);

  // 3. Deploy AccessControlContract, also pointing at IdentityContract
  const AccessControlContractFactory = await ethers.getContractFactory("AccessControlContract");
  const accessControlContract = await AccessControlContractFactory.deploy(identityAddress);
  await accessControlContract.waitForDeployment();
  const accessControlAddress = await accessControlContract.getAddress();
  console.log("✅ AccessControlContract deployed to:", accessControlAddress);

  if (network.name === "localhost") {
    const repoRoot = join(__dirname, "..", "..");
    const backendUpdated = updateEnvAddresses(join(repoRoot, "apps", "backend", ".env"), {
      IDENTITY_CONTRACT_ADDRESS: identityAddress,
      CREDENTIAL_CONTRACT_ADDRESS: credentialAddress,
      ACCESS_CONTROL_CONTRACT_ADDRESS: accessControlAddress,
    });
    const frontendUpdated = updateEnvAddresses(join(repoRoot, "apps", "frontend", ".env"), {
      VITE_IDENTITY_CONTRACT_ADDRESS: identityAddress,
      VITE_CREDENTIAL_CONTRACT_ADDRESS: credentialAddress,
      VITE_ACCESS_CONTROL_CONTRACT_ADDRESS: accessControlAddress,
    });
    if (backendUpdated || frontendUpdated) {
      console.log("\n✅ Synced contract addresses into local .env files.");
    }
  }

  console.log("\nContract addresses (apps/backend/.env & apps/frontend/.env):");
  console.log(`IDENTITY_CONTRACT_ADDRESS=${identityAddress}`);
  console.log(`CREDENTIAL_CONTRACT_ADDRESS=${credentialAddress}`);
  console.log(`ACCESS_CONTROL_CONTRACT_ADDRESS=${accessControlAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
