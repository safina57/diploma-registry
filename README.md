# Diploma integrity and authenticity on a private blockchain

GL5 Blockchain project, INSAT, 2026/2027.

A university issues diplomas by recording their SHA-256 hash (or the Merkle root of a whole class) in the `CertificateRegistry` smart contract. A recruiter checks a PDF through read only calls to the Verifier node. PDFs and personal data never go on chain.

**Status:** both 3-node networks work. The contract is tested and deployed on both networks. The application issues, checks and revokes diplomas. The measurements, resilience tests and threat analysis are complete.

## Team

Mohamed Amine Haouas, Kacem Mathlouthi, Oussema Kraiem, Mootez Souilem. See the [work split](docs/work-split.md).

## Structure

| Folder | Content |
|---|---|
| `network/pow`, `network/clique` | Genesis, configuration and start scripts of the two 3-node networks |
| `blockchain` | Hardhat project: contract, tests, deployment scripts |
| `app` | Web application: verification page, University page, fictional diplomas |
| `experiments` | Scripts, raw data and graphs (consensus, gas, resilience) |
| `docs` | Work split, bibliography, captures, contract, application, STRIDE |

## Prerequisites and versions

| Tool | Version |
|---|---|
| Docker with Compose | tested with Docker 29.8 and Compose 5.6, about 4 GB of memory for the PoW network |
| Geth | 1.11.6, from the `ethereum/client-go:v1.11.6` image, nothing to install |
| Node.js | tested with 26.8 |
| Hardhat, Solidity | 2.x and 0.8.28, installed by `npm install` |
| uv | only to draw the graphs again |
| Bash and OpenSSL | included on macOS and Linux, use WSL on Windows |

Geth 1.11.6 supports both Ethash (PoW, removed in 1.12) and Clique (PoA, removed in 1.14).

## Start the networks

```sh
cd network
./net.sh setup          # creates the missing accounts and the Clique genesis
./net.sh up clique      # or: pow
./net.sh status clique  # peers, block number and hash on the 3 nodes
./net.sh roles clique   # who produced the latest blocks
./net.sh down clique    # stop, the chain is kept
```

`stop` and `start` act on one node, `split` cuts one node off and `join` reconnects them, `console` opens a Geth console, `reset` deletes the chain. Run `./net.sh` alone for the full list.

| | PoW | Clique |
|---|---|---|
| Chain ID | 2026 | 2027 |
| University | mines, 1 thread | signs blocks |
| Ministry | mines, 1 thread | signs blocks |
| Verifier | follows the chain | signs blocks |
| Block time | variable, set by the difficulty (`0x100000` at genesis) | 5 s period |
| RPC ports (University, Ministry, Verifier) | 8545, 8546, 8547 | 8645, 8646, 8647 |

- On its first start, the PoW network generates its mining data (about 1 GB per miner, 30 seconds or more) before the first block.
- Nodes run with `--nodiscover`, so `net.sh` links them with `admin.addPeer`.
- RPC ports are open on this computer only and expose `eth`, `net` and `web3`.
- `setup` writes keys and passwords in `network/secrets/`, which Git ignores. Each computer therefore has its own addresses and its own Clique genesis, built from `clique/genesis.template.json`.
- Captures of both networks in sync are in `docs/captures`.
- The `issuer` account belongs to the University and issues diplomas. The `admin` account deploys the contract and manages roles. Both are separate from the sealing accounts and are never unlocked on a node.

## Test and deploy the contract

```sh
cd blockchain
npm install
npm test                # local Hardhat network, no Geth node needed

cd ../network && ./net.sh up clique && cd ../blockchain   # or: pow
npm run deploy:clique   # writes deployments/clique.json
npm run check:clique    # issues, checks and revokes fictional diplomas on the network
```

- `deployments/` holds the address of the contract on each network. Addresses belong to the computer that deployed: deploy again on a new computer or after `net.sh reset`.
- `deploy` first sends test money to the `admin` and `issuer` accounts if they need it. On a new PoW network, it first waits until the University has mined a few blocks.
- On its first use, Hardhat may ask to send usage data. Answer `n`, or set `HARDHAT_DISABLE_TELEMETRY_PROMPT=true`.
- The compiler uses `evmVersion: "paris"`, because both networks stop at the London upgrade.
- Issue and check real PDF files from the terminal, without the application (`verify` reads the Verifier node and needs no account):

  ```sh
  npm run issue:clique -- diploma.pdf                       # one by one
  npm run issue:clique -- --class "GL5 2027" class/*.pdf    # as a class, writes the proof files
  npm run verify:clique -- diploma.pdf [diploma.proof.json]
  ```
- `scripts/merkle.js` builds the Merkle tree and the proofs.
- Results, gas figures and the Merkle convention: [docs/contract.md](docs/contract.md).

## Run the applications

Deploy the contract first (see above) and keep the network running.

```sh
cd app
npm install
npm run dev             # then open http://localhost:5173
npm test                # Merkle tree and proof files (needs npm install in blockchain too)
npm run diplomas        # creates the 12 fictional diplomas again
```

- **Check a diploma:** choose a PDF, and its proof file if it was issued with a class.
- **University:** open the account with the file in `network/secrets/issuer/keystore` and the password in `network/secrets/issuer/password`. Then issue or revoke.
- The proof files in `app/samples/proofs` belong to the contract and batch of the computer that issued them. On another computer, issue the class and download new ones.
- Demo of scenarios 1 to 6 and technical choices: [docs/application.md](docs/application.md).

## Reproduce the measurements

Consensus, gas and resilience: see [experiments](experiments/README.md) for the results, the commands and the graphs. The threat analysis is in [docs/stride.md](docs/stride.md).

## Git rules

1. Everyone commits their own work from their own account.
2. One branch per task, merged through a pull request reviewed by another member. Do not squash, so authorship is kept.
3. Work done together uses a `Co-authored-by: Name <email>` line.
4. At the end of each week: `git tag semaine-N && git push origin semaine-N`, then `final`.
