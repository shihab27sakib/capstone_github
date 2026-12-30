const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying DocumentVerification with account:", deployer.address);

  const Factory = await hre.ethers.getContractFactory("DocumentVerification");
  const contract = await Factory.deploy();
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  const tx = contract.deploymentTransaction();
  console.log("DocumentVerification deployed to:", contractAddress);
  console.log("Deployment tx hash:", tx ? tx.hash : "unknown");

  const artifact = await hre.artifacts.readArtifact("DocumentVerification");
  const outPath = path.join(__dirname, "..", "deployed-contract.json");
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        address: contractAddress,
        network: hre.network.name,
        chainId: hre.network.config.chainId || 31337,
        deployer: deployer.address,
        abi: artifact.abi,
        deployedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  console.log("Saved deployment artifact to:", outPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
