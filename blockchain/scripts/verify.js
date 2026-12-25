// Checks a PDF from the terminal, with read-only calls to the Verifier node and no account.
// Usage: npm run verify:clique -- diploma.pdf [diploma.proof.json]
process.env.HARDHAT_NETWORK = process.argv[2]; // set here, because Windows cannot set it in an npm script
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
const { verifier, deploymentFile } = require("./network");
const { fingerprint } = require("./merkle");

const STATUS = ["Unknown or invalid", "Valid", "Revoked"];

async function main() {
  const [pdf, proofFile] = process.argv.slice(3).map((file) => path.resolve(process.env.INIT_CWD ?? ".", file));
  if (!pdf) throw new Error("Usage: diploma.pdf [diploma.proof.json]");
  const hash = fingerprint(readFileSync(pdf));
  const { address, chainId } = JSON.parse(readFileSync(deploymentFile, "utf8"));
  const registry = await ethers.getContractAt("CertificateRegistry", address, verifier);

  let status;
  if (proofFile) {
    const { batchId, diplomaHash, proof, merkleRoot, ...from } = JSON.parse(readFileSync(proofFile, "utf8"));
    // The contract is the one of our own configuration, never one chosen by the proof file.
    const ours = from.contractAddress?.toLowerCase() === address.toLowerCase() && from.chainId === chainId;
    const sameDiploma = diplomaHash?.toLowerCase() === hash;
    const sameRoot = ours && sameDiploma && (await registry.batches(batchId)).merkleRoot === merkleRoot?.toLowerCase();
    status = sameRoot ? await registry.verifyBatchDiploma(batchId, hash, proof) : 0;
  } else {
    status = await registry.verifyDiploma(hash);
    // Revocations are saved by fingerprint, so a cancelled diploma of a class is recognised without its proof file.
    if (status === 0n && (await registry.diplomas(hash)).revokedAt) status = 2n;
  }
  console.log(`${path.basename(pdf)}: ${STATUS[status]}\nFingerprint ${hash}`);
}

main().catch((error) => {
  console.error(error.shortMessage ?? error.message);
  process.exitCode = 1;
});
