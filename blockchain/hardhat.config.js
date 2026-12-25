const { readFileSync } = require("node:fs");
const path = require("node:path");
const { parseEnv } = require("node:util");
require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");
require("hardhat-gas-reporter");

// Same ports and chain ID as the Docker containers.
const node = (name) => {
  const settings = parseEnv(readFileSync(path.join(__dirname, `../network/${name}/settings.env`), "utf8"));
  return {
    url: `http://127.0.0.1:${settings.RPC_UNIVERSITY}`,
    verifierUrl: `http://127.0.0.1:${settings.RPC_VERIFIER}`,
    chainId: Number(settings.CHAIN_ID),
  };
};

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      evmVersion: "paris", // our networks stop at London: no PUSH0 instruction
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    // Transactions go to the University node. Keys come from network/secrets (see scripts/network.js).
    pow: node("pow"),
    clique: node("clique"),
  },
  gasReporter: { enabled: true, offline: true, noColors: !process.stdout.isTTY },
};
