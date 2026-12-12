require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");
require("hardhat-gas-reporter");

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
    pow: { url: "http://127.0.0.1:8545", chainId: 2026 },
    clique: { url: "http://127.0.0.1:8645", chainId: 2027 },
  },
  gasReporter: { enabled: true, offline: true, noColors: Boolean(process.env.NO_COLOR) },
};
