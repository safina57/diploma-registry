// Access to the private networks: nodes, and accounts created by network/net.sh.
const { readFileSync, readdirSync } = require("node:fs");
const path = require("node:path");
const { JsonRpcProvider, Wallet } = require("ethers");
const { network } = require("hardhat");

const secrets = path.join(__dirname, "../../network/secrets");
const deploymentFile = path.join(__dirname, `../deployments/${network.name}.json`);

if (!["pow", "clique"].includes(network.name)) throw new Error("Use --network pow or --network clique");

const connect = (url) => new JsonRpcProvider(url, network.config.chainId, { staticNetwork: true, pollingInterval: 500 });
const university = connect(network.config.url);
const verifier = connect(network.config.verifierUrl);

/** Unlocks an account in this process only. The key is never sent to a node. Skips files such as .DS_Store. */
async function account(name) {
  const folder = path.join(secrets, name);
  const keystore = path.join(folder, "keystore");
  const json = readFileSync(path.join(keystore, readdirSync(keystore).find((file) => file.startsWith("UTC--"))), "utf8");
  const password = readFileSync(path.join(folder, "password"), "utf8").trim();
  return (await Wallet.fromEncryptedJson(json, password)).connect(university);
}

module.exports = { university, verifier, account, deploymentFile };
