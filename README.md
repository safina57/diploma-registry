# Diploma integrity and authenticity on a private blockchain

GL5 Blockchain project, INSAT, 2026/2027.

A university issues diplomas by recording their SHA-256 hash (or the Merkle root of a whole class) in the `CertificateRegistry` smart contract. A recruiter checks a PDF through read only calls to the Verifier node. PDFs and personal data never go on chain.

**Status:** both 3-node networks work. First consensus measurements are done. The contract and applications come next.

## Team

Mohamed Amine Haouas, Kacem Mathlouthi, Oussema Kraiem, Mootez Souilem. See the [work split](docs/work-split.md).

## Structure

| Folder | Content |
|---|---|
| `network/pow`, `network/clique` | Genesis, configuration and start scripts of the two 3-node networks |
| `blockchain` | Hardhat project: contract, tests, deployment scripts |
| `app/issuer`, `app/verifier` | Issuing and verification applications |
| `experiments` | Scripts, raw data and graphs (consensus, gas, resilience) |
| `docs` | Work split, bibliography, captures, STRIDE |

## Prerequisites and versions

| Tool | Version |
|---|---|
| Docker with Compose | tested with Docker 29.8 and Compose 5.6, about 4 GB of memory for the PoW network |
| Geth | 1.11.6, from the `ethereum/client-go:v1.11.6` image, nothing to install |
| Bash and OpenSSL | included on macOS and Linux, use WSL on Windows |

Geth 1.11.6 supports both Ethash (PoW, removed in 1.12) and Clique (PoA, removed in 1.14).

## Start the networks

```sh
cd network
./net.sh setup          # once: creates the accounts and the Clique genesis
./net.sh up clique      # or: pow
./net.sh status clique  # peers, block number and hash on the 3 nodes
./net.sh roles clique   # who produced the latest blocks
./net.sh down clique    # stop, the chain is kept
```

`stop` and `start` act on one node, `console` opens a Geth console, `reset` deletes the chain. Run `./net.sh` alone for the full list.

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
- The `issuer` account will issue diplomas. It is separate from the sealing accounts and is never unlocked on a node.

## Test and deploy the contract

To complete in week 2.

## Run the applications

To complete in week 3.

## Reproduce the measurements

Requires Node.js (tested with 26.8). Consensus: see [experiments/consensus](experiments/consensus/README.md). Gas and resilience come in week 4.

## Git rules

1. Everyone commits their own work from their own account.
2. One branch per task, merged through a pull request reviewed by another member. Do not squash, so authorship is kept.
3. Work done together uses a `Co-authored-by: Name <email>` line.
4. At the end of each week: `git tag semaine-N && git push origin semaine-N`, then `final`.
