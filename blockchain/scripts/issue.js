// Issues real PDF files from the terminal, like the University page of the application.
// One by one: npm run issue:clique -- one.pdf two.pdf
// As a class: npm run issue:clique -- --class "GL5 2027" *.pdf   (writes one .proof.json next to each PDF)
process.env.HARDHAT_NETWORK = process.argv[2]; // set here, because Windows cannot set it in an npm script
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { ethers } = require("hardhat");
const { verifier, account, deploymentFile } = require("./network");
const { fingerprint, buildBatch } = require("./merkle");

async function main() {
  const args = process.argv.slice(3);
  const label = args[0] === "--class" ? args.splice(0, 2)[1] : null;
  if (!args.length || label === undefined || label === "") throw new Error('Usage: [--class "class name"] file.pdf ...');
  const files = args.map((file) => path.resolve(process.env.INIT_CWD ?? ".", file));
  const hashes = files.map((file) => {
    const bytes = readFileSync(file);
    if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error(`Not a PDF: ${file}`);
    return fingerprint(bytes);
  });

  const { address, chainId } = JSON.parse(readFileSync(deploymentFile, "utf8"));
  const registry = await ethers.getContractAt("CertificateRegistry", address, await account("issuer"));
  const send = async (transaction) => {
    const receipt = await (await transaction).wait();
    await verifier.waitForTransaction(receipt.hash, 1, 60_000);
    return `block ${receipt.blockNumber}, gas ${receipt.gasUsed}`;
  };

  if (label === null) {
    // Test every diploma first, so that one refusal does not leave the list half issued.
    if (new Set(hashes).size !== hashes.length) throw new Error("The same diploma appears twice");
    for (const [i, hash] of hashes.entries()) {
      await registry.issueDiploma.staticCall(hash).catch((error) => {
        error.file = path.basename(files[i]);
        throw error;
      });
    }
    for (const [i, hash] of hashes.entries()) {
      console.log(`${path.basename(files[i])}: ${await send(registry.issueDiploma(hash))}`);
    }
    return;
  }

  const { root, proofs } = buildBatch(hashes);
  const reader = registry.connect(verifier);
  let batchId = Number(await reader.batchIdOf(root));
  if (batchId) {
    // Same as the application: lost proofs can be made again from the PDFs.
    console.log(`Already issued as batch ${batchId}, no transaction sent`);
  } else {
    console.log(`${label}, ${files.length} diplomas: ${await send(registry.issueBatch(root, label))}`);
    batchId = Number(await reader.batchIdOf(root));
  }
  files.forEach((file, i) => {
    const proof = { batchId, diplomaHash: hashes[i], proof: proofs[i], merkleRoot: root, contractAddress: address, chainId };
    writeFileSync(file.replace(/(\.pdf)?$/i, ".proof.json"), JSON.stringify(proof, null, 2) + "\n");
  });
  console.log(`Batch ${batchId}, one proof file written next to each PDF`);
}

main().catch(async (error) => {
  const { interface: contract } = await ethers.getContractFactory("CertificateRegistry");
  const refused = error.data && contract.parseError(error.data);
  const file = error.file ? `${error.file}: ` : "";
  console.error(refused ? `${file}Refused by the contract: ${refused.name} ${refused.args}` : (error.shortMessage ?? error.message));
  process.exitCode = 1;
});
