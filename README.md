# Diploma integrity and authenticity on a private blockchain

GL5 Blockchain project, INSAT, 2026/2027.

A university issues diplomas by recording their SHA-256 hash (or the Merkle root of a whole class) in the `CertificateRegistry` smart contract. A recruiter checks a PDF through read only calls to the Verifier node. PDFs and personal data never go on chain.

**Status:** repository structure only. Each section below is filled in when its part works.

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

To complete in week 1. The Geth version must support both Ethash and Clique (1.11.x, for example).

## Start the networks

To complete in week 1.

## Test and deploy the contract

To complete in week 2.

## Run the applications

To complete in week 3.

## Reproduce the measurements

To complete in week 4.

## Git rules

1. Everyone commits their own work from their own account.
2. One branch per task, merged through a pull request reviewed by another member. Do not squash, so authorship is kept.
3. Work done together uses a `Co-authored-by: Name <email>` line.
4. At the end of each week: `git tag semaine-N && git push origin semaine-N`, then `final`.
