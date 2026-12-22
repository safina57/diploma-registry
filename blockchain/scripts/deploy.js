// Deploys CertificateRegistry. Usage: npm run deploy:pow (or deploy:clique)
const { mkdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { ethers, network } = require("hardhat");
const { university, verifier, account, deploymentFile } = require("./network");

async function main() {
  const admin = await account("admin");
  const issuer = await account("issuer");

  // Test money for fees. PoW: from the mining rewards. Clique: the genesis funds the issuer.
  const funder = network.name === "pow" ? await account("university") : issuer;
  const poor = [];
  for (const { address } of [admin, issuer]) {
    if (address !== funder.address && (await university.getBalance(address)) < ethers.parseEther("1")) poor.push(address);
  }
  // On a new PoW chain, the University must first win a few blocks (2 ETH each).
  const needed = ethers.parseEther(String(2 * poor.length + 1));
  if (poor.length && (await university.getBalance(funder.address)) < needed) {
    console.log("Waiting for the University to mine enough test money...");
    while ((await university.getBalance(funder.address)) < needed) await new Promise((r) => setTimeout(r, 1000));
  }
  for (const address of poor) {
    await (await funder.sendTransaction({ to: address, value: ethers.parseEther("2") })).wait();
  }

  const factory = await ethers.getContractFactory("CertificateRegistry", admin);
  const contract = await factory.deploy(issuer.address);
  const receipt = await contract.deploymentTransaction().wait();
  const address = await contract.getAddress();

  // The Verifier must hold the same code: this proves the deployment reached the other nodes.
  await verifier.waitForTransaction(receipt.hash, 1, 60_000);
  if ((await verifier.getCode(address)) === "0x") throw new Error("Contract not found on the Verifier node");

  const deployment = {
    network: network.name,
    chainId: network.config.chainId,
    address,
    admin: admin.address,
    issuer: issuer.address,
    transaction: receipt.hash,
    block: receipt.blockNumber,
    gasUsed: Number(receipt.gasUsed),
  };
  mkdirSync(path.dirname(deploymentFile), { recursive: true });
  writeFileSync(deploymentFile, JSON.stringify(deployment, null, 2) + "\n");
  console.log(deployment);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
