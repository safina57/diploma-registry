// Measures one running network: block time, transaction confirmation delay, CPU per node.
// Usage: node measure.mjs <pow|clique> [block intervals, default 30] [transactions, default 15]
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { parseEnv, promisify } from "node:util";
import { JsonRpcProvider, Wallet } from "ethers";

const [net, wantBlocks = "30", wantTx = "15"] = process.argv.slice(2);
if (!["pow", "clique"].includes(net)) throw new Error("usage: node measure.mjs <pow|clique> [blocks] [tx]");
const run = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = new URL("../../network/", import.meta.url);
const nodes = ["university", "ministry", "verifier"];
const settings = parseEnv(readFileSync(new URL(`${net}/settings.env`, root), "utf8"));

const university = new JsonRpcProvider(`http://127.0.0.1:${settings.RPC_UNIVERSITY}`, undefined, { staticNetwork: true });
const verifier = new JsonRpcProvider(`http://127.0.0.1:${settings.RPC_VERIFIER}`, undefined, { staticNetwork: true });
const height = async () => Number(await verifier.send("eth_blockNumber", []));

// PoW: the University pays with its mining rewards. Clique: the issuer is funded in the genesis.
const folder = new URL(`secrets/${net === "pow" ? "university" : "issuer"}/`, root);
const file = readdirSync(new URL("keystore/", folder)).find((name) => name.startsWith("UTC--"));
const wallet = (await Wallet.fromEncryptedJson(
  readFileSync(new URL(`keystore/${file}`, folder), "utf8"),
  readFileSync(new URL("password", folder), "utf8").trim(),
)).connect(university);

console.log(`${net}: warming up (2 new blocks)`);
const start = await height();
while ((await height()) < start + 2) await sleep(300);
const first = await height();

let finished = false;
const cpu = { university: [], ministry: [], verifier: [] };
async function sampleCpu() {
  while (!finished) {
    const { stdout } = await run("docker", ["stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}}", ...nodes.map((n) => `${net}-${n}`)]);
    for (const line of stdout.trim().split("\n")) {
      const [name, value] = line.split(" ");
      cpu[name.replace(`${net}-`, "")].push(parseFloat(value));
    }
    await sleep(3000);
  }
}

const delays = [];
async function sendTransactions() {
  for (let i = 0; i < Number(wantTx); i++) {
    await sleep(Math.random() * 5000); // random moment, not always just after a block
    const t0 = performance.now();
    const tx = await wallet.sendTransaction({ to: wallet.address, value: 0 });
    while (!(await verifier.send("eth_getTransactionReceipt", [tx.hash]))) await sleep(100);
    delays.push((performance.now() - t0) / 1000);
    console.log(`${net}: tx ${i + 1}/${wantTx} ${delays.at(-1).toFixed(1)} s`);
  }
}

const cpuLoop = sampleCpu();
await sendTransactions();
while ((await height()) < first + Number(wantBlocks)) await sleep(500);
finished = true;
await cpuLoop;

const last = await height();
const stamps = [];
const difficulties = [];
for (let i = first; i <= last; i++) {
  const block = await verifier.send("eth_getBlockByNumber", ["0x" + i.toString(16), false]);
  stamps.push(Number(block.timestamp));
  difficulties.push(Number(block.difficulty));
}
const intervals = stamps.slice(1).map((t, i) => t - stamps[i]);

const stats = (x) => {
  const mean = x.reduce((a, b) => a + b, 0) / x.length;
  const sd = Math.sqrt(x.reduce((a, b) => a + (b - mean) ** 2, 0) / (x.length - 1));
  return { n: x.length, mean: +mean.toFixed(2), sd: +sd.toFixed(2), min: +Math.min(...x).toFixed(2), max: +Math.max(...x).toFixed(2) };
};
const result = {
  network: net,
  date: new Date().toISOString(),
  conditions: {
    machine: `${cpus()[0].model}, ${cpus().length} cores, ${Math.round(totalmem() / 2 ** 30)} GB`,
    geth: (await verifier.send("web3_clientVersion", [])).split("/").slice(-3).join(" "),
    blocks: [first, last],
    difficulty: [Math.min(...difficulties), Math.max(...difficulties)],
  },
  summary: {
    blockTimeSeconds: stats(intervals),
    confirmationSeconds: stats(delays),
    cpuPercentOfOneCore: Object.fromEntries(nodes.map((n) => [n, stats(cpu[n])])),
  },
  raw: { intervals, delays: delays.map((d) => +d.toFixed(3)), cpu },
};
mkdirSync(new URL("results/", import.meta.url), { recursive: true });
writeFileSync(new URL(`results/${net}.json`, import.meta.url), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result.summary, null, 1));
