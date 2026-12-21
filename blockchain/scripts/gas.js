// Gas of 1, 10, 50 and 100 diplomas, issued one by one or as a class. Values come from the receipts.
// Usage: npm run gas:pow (or gas:clique). Writes experiments/gas/results/<network>.json
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { ethers, network } = require("hardhat");
const { university, account, deploymentFile } = require("./network");
const { fingerprint, buildBatch } = require("./merkle");

const SIZES = [1, 10, 50, 100];
const REPEATS = 10; // classes of each size

const stats = (values) => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, values.length - 1));
  return { n: values.length, mean: +mean.toFixed(1), sd: +sd.toFixed(1), min: Math.min(...values), max: Math.max(...values) };
};

async function main() {
  const { address } = JSON.parse(readFileSync(deploymentFile, "utf8"));
  const issuer = await account("issuer");
  const registry = await ethers.getContractAt("CertificateRegistry", address, issuer);
  const run = Date.now();
  const makeClass = (size, tag) => Array.from({ length: size }, (_, i) => fingerprint(`gas ${run} ${tag} ${i}`));

  let nonce = await university.getTransactionCount(issuer.address, "pending");
  // A fixed gas limit avoids one estimate per transaction.
  const send = (method, ...args) => registry[method](...args, { nonce: nonce++, gasLimit: 300_000 });
  const gasOf = async (transactions) =>
    (await Promise.all(transactions.map((t) => t.wait()))).map((receipt) => Number(receipt.gasUsed));

  const rows = [];
  for (const size of SIZES) {
    const single = [];
    for (const hash of makeClass(size, `single ${size}`)) single.push(await send("issueDiploma", hash));
    const batch = [];
    let proofLength = 0;
    for (let r = 0; r < REPEATS; r++) {
      const { root, proofs } = buildBatch(makeClass(size, `class ${size} ${r}`));
      proofLength = Math.max(...proofs.map((p) => p.length));
      batch.push(await send("issueBatch", root, "GL5 2027"));
    }
    const [singleGas, batchGas] = [await gasOf(single), await gasOf(batch)];
    const total = singleGas.reduce((a, b) => a + b, 0);
    const row = { size, oneByOneTotal: total, oneByOne: stats(singleGas), batch: stats(batchGas), proofLength };
    row.ratio = +(total / row.batch.mean).toFixed(1);
    rows.push(row);
    console.log(`${network.name} ${size}: one by one ${total}, class ${row.batch.mean} ± ${row.batch.sd}, ratio ${row.ratio}`);
  }
  const file = path.join(__dirname, `../../experiments/gas/results/${network.name}.json`);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ network: network.name, date: new Date().toISOString(), contract: address, rows }, null, 2) + "\n");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
