import { ethers } from "hardhat";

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

  console.log("\nCopy these into apps/backend/.env:");
  console.log(`IDENTITY_CONTRACT_ADDRESS=${identityAddress}`);
  console.log(`CREDENTIAL_CONTRACT_ADDRESS=${credentialAddress}`);
  console.log(`ACCESS_CONTROL_CONTRACT_ADDRESS=${accessControlAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
