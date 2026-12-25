// Failure tests on one running network. Usage: node run.mjs <pow|clique>
//   1. stop and restart the Verifier   2. unplug the Verifier from the network
//   3. partition: University alone     4. stop block producers one after the other
// A diploma is issued during each failure. Writes results/<network>.txt and results/<network>.json
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { parseEnv, promisify } from "node:util";
import { Contract, JsonRpcProvider, Wallet, sha256, toUtf8Bytes } from "ethers";

const net = process.argv[2];
if (!["pow", "clique"].includes(net)) throw new Error("usage: node run.mjs <pow|clique>");
const folder = new URL("../../network/", import.meta.url);
const run = promisify(execFile);
const sleep = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));
const NODES = ["university", "ministry", "verifier"];
const settings = parseEnv(readFileSync(new URL(`${net}/settings.env`, folder), "utf8"));
const chain = `diplomas-${net}_chain`;
const verifierIp = `${settings.SUBNET}.13`;

const rpc = Object.fromEntries(
  NODES.map((n) => [n, new JsonRpcProvider(`http://127.0.0.1:${settings[`RPC_${n.toUpperCase()}`]}`, Number(settings.CHAIN_ID), { staticNetwork: true, pollingInterval: 500, cacheTimeout: -1 })]),
);
const keys = new URL("secrets/issuer/", folder);
const issuer = await Wallet.fromEncryptedJson(
  readFileSync(new URL(`keystore/${readdirSync(new URL("keystore/", keys)).find((name) => name.startsWith("UTC--"))}`, keys), "utf8"),
  readFileSync(new URL("password", keys), "utf8").trim(),
);
const { address } = JSON.parse(readFileSync(new URL(`../blockchain/deployments/${net}.json`, folder), "utf8"));
const abi = ["function issueDiploma(bytes32)", "function verifyDiploma(bytes32) view returns (uint8)"];

const lines = [];
const events = [];
const t0 = Date.now();
const log = (text) => {
  lines.push(text);
  console.log(`${net}| ${text}`);
};
const step = (text) => log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s] ${text}`);
const title = (text) => log(`\n=== ${text}`);
const sh = async (command, ...args) => {
  step(`$ ${command === "net" ? "./net.sh" : command} ${args.join(" ")}`);
  await run(command === "net" ? "./net.sh" : command, args, { cwd: folder });
};
const js = async (node, code) => (await run("docker", ["exec", `${net}-${node}`, "geth", "--exec", code, "attach", "/data/geth.ipc"])).stdout.trim();

/** State of a node, read inside its container, so that it also works when the node is unplugged. */
async function state(node) {
  try {
    const code = "JSON.stringify({n:eth.blockNumber,h:eth.getBlock(eth.blockNumber).hash,p:admin.peers.length,q:txpool.status.pending+txpool.status.queued})";
    const { n, h, p, q } = JSON.parse(JSON.parse(await js(node, code)));
    return { node, block: n, hash: h, peers: p, waiting: q };
  } catch {
    return { node, stopped: true };
  }
}
const hashAt = async (node, n) => JSON.parse(await js(node, `eth.getBlock(${n}).hash`));
const NAMES = ["unknown", "valid", "revoked"];
const diplomaOn = async (node, hash) =>
  NAMES[Number(await new Contract(address, abi, rpc[node]).verifyDiploma(hash).catch(() => NaN))] ?? "no answer";

async function show(label, diploma) {
  const states = await Promise.all(NODES.map(state));
  step(label);
  for (const s of states) {
    if (diploma && !s.stopped) s.diploma = await diplomaOn(s.node, diploma);
    log(
      s.stopped
        ? `        ${s.node.padEnd(11)} stopped`
        : `        ${s.node.padEnd(11)} block ${s.block} ${s.hash.slice(0, 10)}  peers ${s.peers}  waiting tx ${s.waiting}${diploma ? `  diploma ${s.diploma}` : ""}`,
    );
  }
  events.push({ second: Math.round((Date.now() - t0) / 1000), label, states });
  return states;
}

/** Sends a diploma to one node without waiting for a block. */
async function issue(node) {
  const diploma = sha256(toUtf8Bytes(`resilience ${net} ${Date.now()}`));
  const tx = await new Contract(address, abi, issuer.connect(rpc[node])).issueDiploma(diploma, { gasLimit: 100_000 });
  step(`diploma sent to the ${node} node, tx ${tx.hash.slice(0, 10)}`);
  return { diploma, hash: tx.hash };
}
const minedIn = async (node, hash) => (await rpc[node].send("eth_getTransactionReceipt", [hash]))?.blockHash;

/** Waits until all nodes have the same block at the same height, twice in a row. Returns the seconds taken. */
async function untilSynced(limit = 150) {
  const start = Date.now();
  for (let same = 0; (Date.now() - start) / 1000 < limit; await sleep(0.5)) {
    const states = await Promise.all(NODES.map(state));
    if (states.some((s) => s.stopped)) { same = 0; continue; }
    const low = Math.min(...states.map((s) => s.block));
    const hashes = await Promise.all(NODES.map((n) => hashAt(n, low)));
    const close = Math.max(...states.map((s) => s.block)) - low <= 1;
    same = close && new Set(hashes).size === 1 ? same + 1 : 0;
    if (same === 2) {
      const seconds = Math.round((Date.now() - start) / 1000);
      step(`all nodes agree again on block ${low}, after ${seconds} s`);
      return seconds;
    }
  }
  step(`NOT synchronised after ${limit} s`);
  return null;
}
const blocksIn = async (node, seconds) => {
  const from = await rpc[node].getBlockNumber();
  await sleep(seconds);
  return (await rpc[node].getBlockNumber()) - from;
};
const summary = {};

title("Before the tests");
await untilSynced();
await show("starting state");

title("Test 1: stop and restart the Verifier");
await sh("net", "stop", net, "verifier");
const one = await issue("university");
await rpc.university.waitForTransaction(one.hash);
await sleep(20);
await show("Verifier stopped, the others continue", one.diploma);
await sh("net", "start", net, "verifier");
summary.restartResyncSeconds = await untilSynced();
await show("after the restart", one.diploma);

title("Test 2: unplug the Verifier, then plug it back");
await sh("docker", "network", "disconnect", chain, `${net}-verifier`);
const two = await issue("university");
await rpc.university.waitForTransaction(two.hash);
await sleep(25);
await show("Verifier unplugged");
step(`diploma on the University node: ${await diplomaOn("university", two.diploma)}`);
await sh("docker", "network", "connect", "--ip", verifierIp, chain, `${net}-verifier`);
await sh("net", "join", net);
summary.unplugResyncSeconds = await untilSynced();
await show("after reconnection", two.diploma);

title("Test 3: partition, University alone against Ministry and Verifier");
const fork = Math.min(...(await show("before the partition")).map((s) => s.block));
await sh("net", "split", net, "university");
const three = await issue("university");
await sleep(net === "pow" ? 90 : 45);
const during = await show("during the partition", three.diploma);
const branch = {};
for (const s of during) {
  branch[s.node] = {};
  for (let n = fork; n <= s.block; n++) branch[s.node][n] = await hashAt(s.node, n);
}
const heights = Object.keys(branch.university).map(Number).filter((n) => branch.ministry[n]);
const firstDifference = heights.find((n) => branch.university[n] !== branch.ministry[n]);
step(`first different block: ${firstDifference ?? "none"}`);
const minedBefore = await minedIn("university", three.hash);
step(`diploma transaction on the University side: ${minedBefore ? "in a block" : "waiting"}`);
await sh("net", "join", net);
summary.partitionResyncSeconds = await untilSynced();
await show("after reconnection", three.diploma);
summary.replacedBlocks = {};
for (const node of NODES) {
  let replaced = 0;
  for (const [n, hash] of Object.entries(branch[node])) if ((await hashAt(node, n)) !== hash) replaced++;
  summary.replacedBlocks[node] = replaced;
}
step(`blocks replaced by the reorganisation: ${JSON.stringify(summary.replacedBlocks)}`);
const receipt = await rpc.university.waitForTransaction(three.hash, 1, 90_000);
summary.diplomaMovedToAnotherBlock = Boolean(minedBefore) && receipt.blockHash !== minedBefore;
await sleep(6);
await show(`diploma transaction finally in block ${receipt.blockNumber}`, three.diploma);

title("Test 4: stop block producers one after the other");
const [first, second, last] = net === "clique" ? ["ministry", "verifier", "university"] : ["ministry", "university", "verifier"];
const watch = net === "clique" ? 40 : 60;
summary.blocksWithAllProducers = await blocksIn(last, watch);
step(`all running: ${summary.blocksWithAllProducers} blocks in ${watch} s`);
await sh("net", "stop", net, first);
summary.blocksWithOneStopped = await blocksIn(last, watch);
await show(`one producer stopped: ${summary.blocksWithOneStopped} blocks in ${watch} s`);
await sh("net", "stop", net, second);
await sleep(6); // a block already on its way may still arrive
const four = await issue(last);
summary.blocksWithTwoStopped = await blocksIn(last, 30);
await show(`two producers stopped: ${summary.blocksWithTwoStopped} blocks in 30 s`, four.diploma);
await sh("net", "start", net, second);
await sh("net", "start", net, first);
const restart = Date.now();
await rpc[last].waitForTransaction(four.hash, 1, 120_000);
summary.waitingDiplomaConfirmedSeconds = Math.round((Date.now() - restart) / 1000);
step(`the waiting diploma is confirmed ${summary.waitingDiplomaConfirmedSeconds} s after the restart`);
summary.producersResyncSeconds = await untilSynced();
await show("final state", four.diploma);

log(`\n${JSON.stringify(summary, null, 1)}`);
mkdirSync(new URL("results/", import.meta.url), { recursive: true });
writeFileSync(new URL(`results/${net}.txt`, import.meta.url), lines.join("\n") + "\n");
writeFileSync(new URL(`results/${net}.json`, import.meta.url), JSON.stringify({ network: net, date: new Date(t0).toISOString(), summary, events }, null, 2) + "\n");
process.exit(0);
