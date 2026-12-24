# Application

One React application with two pages. It was checked on 25 December 2026 on both networks.

## Technical choices

| Choice | Why |
|---|---|
| React, TypeScript, Vite | Simple web interface, no server of our own to write |
| shadcn with UI SDK | Ready-made accessible components (buttons, file fields, dialogs) kept in our code |
| ethers.js | Same library as the contract scripts, runs in the browser |
| `@openzeppelin/merkle-tree` | Same tree as the `MerkleProof` contract. `npm test` compares it with `blockchain/scripts/merkle.js` |

## How it reaches the nodes

- **Check a diploma** talks only to the Verifier node, and only with `eth_call`.
- **University** sends signed transactions to the University node.
- The browser calls `/rpc/...` and the Vite server passes the call to the node on this computer. The nodes therefore do not have to accept requests from web pages.

## Safety rules

- The PDF is read in the browser and never sent.
- The University key is opened from its keystore file, signs in the tab, and is never sent or saved.
- The contract address and chain ID come from `blockchain/deployments`, never from the proof file. A proof that names another contract is rejected.
- The Merkle root is read from the contract and compared with the one in the proof.

## Proof file

`batchId`, `diplomaHash`, `proof` (ordered list), `merkleRoot`, `contractAddress`, `chainId`. `app/samples/proofs` holds the 11 proofs of the fictional class issued on Clique.

A cancelled diploma of a class shows as revoked even when its proof file is missing, because the contract saves revocations by fingerprint.

If the proofs of a class are lost, issue the same PDFs as a class again: the application finds the registered batch and makes the proofs again, without a transaction.

## Scenarios 1 to 6

Use the files of `app/samples`. All six gave the expected result on PoW and on Clique.

| Scenario | How | Result |
|---|---|---|
| 1. Issued diploma | Issue `diploma-12.pdf` one by one, then check it | Valid |
| 2. Modified PDF | Check `modified-diploma-01.pdf` | Unknown or invalid |
| 3. Revoked diploma | Revoke `diploma-03.pdf` with its proof, then check it with its proof | Revoked, with date and reason |
| 4. Unauthorised account | Open the `admin` account, then try to issue | Refused by the contract |
| 5. Diploma of a class | Issue diplomas 01 to 11 as a class, then check `diploma-01.pdf` with its proof | Valid |
| 6. Modified proof | Check `diploma-02.pdf` with `modified-diploma-02.proof.json` | Unknown or invalid |

Scenarios 7 (stopped node) and 8 (partition) are in [experiments/resilience](../experiments/resilience/README.md).

Diplomas 01 to 12 are already registered on the computer that made these samples, so a new issue there is refused. For a new live issue, use other PDF files.
