# CertificateRegistry: design and test report

Tests and deployments of 25 December 2026. Full output of the tests: [test-run.txt](test-run.txt).

## Functions

| Function | Who | Effect |
|---|---|---|
| `issueDiploma(hash)` | ISSUER | Registers one SHA-256 fingerprint |
| `issueBatch(root, label)` | ISSUER | Registers a class by its Merkle root and gives it an identifier |
| `revokeDiploma(hash, reason)` | ISSUER | Revokes a diploma issued individually |
| `revokeBatchDiploma(batchId, hash, proof, reason)` | ISSUER | Revokes one diploma of a batch, the others stay valid |
| `verifyDiploma(hash)` | anyone, `view` | Unknown, Valid or Revoked |
| `verifyBatchDiploma(batchId, hash, proof)` | anyone, `view` | Unknown, Valid or Revoked |
| `grantRole`, `revokeRole` | ADMIN | Manages the issuers (OpenZeppelin AccessControl) |

ADMIN is `DEFAULT_ADMIN_ROLE`, given to the deployer. ISSUER goes to the University account. The ADMIN cannot issue directly, but can give itself the ISSUER role.

## Design choices

- **No personal data.** Only fingerprints and roots are stored. The revocation reason is a fixed list (issuing error, fraud, withdrawn, other), so nobody can write a name in it. The batch label is free text: use a class name only.
- **Revocation by fingerprint.** It is kept in `diplomas` for both kinds of issue, so revoking one diploma does not touch its batch.
- **Proof required to revoke in a batch.** The contract knows only the root, so the proof shows that the diploma belongs to the batch.
- **Root read from the contract.** The caller gives a batch identifier, never a root.
- **Limit.** The contract cannot see which fingerprints are inside a batch. It cannot detect that a diploma was issued both alone and in a batch.

## Merkle convention

1. `leaf = keccak256(keccak256(abi.encode(sha256Hash)))`
2. The two children of a node are sorted, smaller first, then `node = keccak256(left, right)`.

This is the standard tree of OpenZeppelin. The contract uses `MerkleProof`, and `blockchain/scripts/merkle.js` uses `@openzeppelin/merkle-tree`. Leaves are hashed twice so that an inner node cannot be presented as a diploma. Sorted pairs mean a proof needs no left or right indication. Test 7 checks the proofs of all 10 diplomas of a class against the contract.

## Tests

17 tests pass on the local Hardhat network: 8 main cases and 9 for the other rules (revocation inside a batch, unauthorised revocation, invalid revocations, invalid or repeated batch, diploma revoked in a batch then issued alone, diploma in two batches, node of the tree presented as a diploma, role management).

As a check of the tests themselves, three faults were introduced in a copy of the contract: single leaf hash, issue without role control, double issue allowed. Each one made two tests fail. A fourth fault, a diploma revoked in a batch that can be issued again alone, makes one test fail.

## Deployment

| | PoW | Clique |
|---|---|---|
| Chain ID | 2026 | 2027 |
| Address | `0xE74a223432382936298c987234246d2Bc75893Ce` | `0xE74a223432382936298c987234246d2Bc75893Ce` |
| Block | 111 | 172 |
| Gas | 1,035,681 | 1,035,681 |

The addresses are the same because an address depends only on the deployer and its transaction count. The two contracts are separate, so an address must always be read together with its chain ID.

`npm run check:<network>` then wrote through the University node and read through the Verifier node. On both networks: valid, modified, revoked, batch proof and wrong proof gave the expected status, and an issue by an account without the ISSUER role was refused.

## First gas figures

Gas used, read in the receipts of the first check on each network.

| Operation | Hardhat (maximum) | PoW | Clique |
|---|---|---|---|
| Issue one diploma | 48,353 | 48,341 | 48,353 |
| Issue a class of 10 (root) | 139,505 | 139,625 | 139,613 |
| Revoke a single diploma | 32,754 | 32,742 | 32,754 |
| Revoke one diploma of a batch | 56,021 | 55,985 | 55,298 |

- Ten diplomas issued one by one would cost about 483,500 gas, against about 139,600 for the batch, 3.5 times less. The batch is cheaper from 3 diplomas.
- The batch cost does not depend on the number of diplomas, since only the root is sent.
- These batches are the first of each contract. The next one cost 122,525 on both networks, because the batch counter was no longer zero.
- The small gaps come from the data sent: a zero byte costs 4 gas, any other byte 16.

Comparison for 10, 50 and 100 diplomas: [experiments/gas](../experiments/gas/README.md).
