// Uses the deployed contract on a private network, with fictional diplomas.
// Writes go to the University node, reads to the Verifier node. Usage: npm run check:pow (or check:clique)
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { ethers, network } = require("hardhat");
const { verifier, account, deploymentFile } = require("./network");
const { fingerprint, buildBatch } = require("./merkle");

const STATUS = ["Unknown", "Valid", "Revoked"];
const FRAUD = 2;

async function main() {
  const { address } = JSON.parse(readFileSync(deploymentFile, "utf8"));
  const issuer = await account("issuer");
  const admin = await account("admin");
  const registry = await ethers.getContractAt("CertificateRegistry", address, issuer);
  const reader = registry.connect(verifier);

  const send = async (name, transaction) => {
    const receipt = await (await transaction).wait();
    await verifier.waitForTransaction(receipt.hash, 1, 60_000);
    console.log(`${name.padEnd(34)} block ${receipt.blockNumber}, gas ${receipt.gasUsed}`);
  };
  const expectStatus = async (name, expected, call) => {
    const status = STATUS[await call];
    assert.equal(status, expected, name);
    console.log(`${name.padEnd(34)} ${status}`);
  };

  const run = Date.now(); // new fingerprints each time
  const hashes = Array.from({ length: 10 }, (_, i) => fingerprint(`Fictional diploma ${i} of run ${run}`));
  const single = fingerprint(`Fictional single diploma of run ${run}`);
  const { root, proofs } = buildBatch(hashes);

  console.log(`${network.name}, contract ${address}`);
  await send("Issue one diploma", registry.issueDiploma(single));
  await expectStatus("Check it", "Valid", reader.verifyDiploma(single));
  await expectStatus("Check a modified file", "Unknown", reader.verifyDiploma(fingerprint("modified")));
  await send("Revoke it", registry.revokeDiploma(single, FRAUD));
  await expectStatus("Check it again", "Revoked", reader.verifyDiploma(single));

  await send("Issue a class of 10", registry.issueBatch(root, "Fictional class"));
  const id = await reader.batchIdOf(root);
  await expectStatus("Check diploma 3 with its proof", "Valid", reader.verifyBatchDiploma(id, hashes[3], proofs[3]));
  await expectStatus("Check it with a wrong proof", "Unknown", reader.verifyBatchDiploma(id, hashes[3], proofs[4]));
  await send("Revoke diploma 3 only", registry.revokeBatchDiploma(id, hashes[3], proofs[3], FRAUD));
  await expectStatus("Check diploma 3 again", "Revoked", reader.verifyBatchDiploma(id, hashes[3], proofs[3]));
  await expectStatus("Check diploma 4", "Valid", reader.verifyBatchDiploma(id, hashes[4], proofs[4]));

  // A fixed gas limit skips the estimate, so the transaction really goes in a block and fails there.
  const refused = await registry.connect(admin).issueDiploma(fingerprint(`refused ${run}`), { gasLimit: 100_000 });
  const receipt = await refused.wait().catch((error) => error.receipt);
  assert.equal(receipt?.status, 0, "an account without the ISSUER role must be refused");
  console.log(`${"Issue without the ISSUER role".padEnd(34)} refused in block ${receipt.blockNumber}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
