# STRIDE threat analysis

| Threat | Category | Consequences | Existing protections | Possible improvements |
|---|---|---|---|---|
| Falsified diploma | Spoofing | A person without a diploma is hired | The fingerprint must be in the contract, which only the ISSUER role can write (scenario 4) | Accreditation of issuers by the ministry |
| Modified PDF | Tampering | False grade or name | SHA-256 changes with any modification (scenario 2) | Electronic signature inside the PDF as a second check |
| Forged proof file or fake contract | Spoofing, Tampering | A false diploma appears valid | Contract address and chain ID fixed in the application, root read from the contract (scenario 6) | Signed releases of the application |
| Theft of the issuer's private key | Spoofing, Elevation of privilege | False diplomas and unjustified revocations, accepted as real | Key encrypted in a keystore, never unlocked on a node. The ADMIN can remove the role. Events show every action | Several signatures, hardware module, alert on each issue |
| Fraudulent issue by an authorised person | Repudiation, Elevation of privilege | A false diploma is registered under the real account | Signed transactions and events identify the account and the time. Revocation is possible | Approval by two people, one account per person, regular audit of the events |
| Unauthorised revocation | Tampering, Elevation of privilege | A real graduate appears revoked | ISSUER role required, tested for single and class diplomas. Reason and account recorded | Approval by two people. A procedure to issue a corrected diploma |
| Theft of the administrator's key | Elevation of privilege | The attacker makes themselves an issuer | Separate account, not used for daily work. Role changes leave an event | Several signatures and a delay before a role change |
| Unavailable node | Denial of service | No verification on that node | Each actor has its own copy. Clique continues with two signers out of three (test 4) | More signers, second node for each actor, monitoring |
| Synchronisation problem or partition | Denial of service, Tampering | A recent diploma is missing on one side, or a result changes after reconnection | Automatic resynchronisation, and the valid chain with the most accumulated work replaces the other (test 3) | Wait for several blocks, warn when the last block is old |
| Unauthorised access to the RPC interface | Information disclosure, Elevation of privilege | Reading of the register, transactions from an unlocked account, overload | Ports open on this computer only. `admin`, `personal`, `miner` and `clique` are not exposed. No CORS. Requests made for another host name are refused, which stops DNS rebinding from a web page | Read-only RPC node without any account, authentication, request limits |
| Personal data on the blockchain | Information disclosure | Permanent publication, conflict with the right to erasure | Only fingerprints and roots. The revocation reason comes from a fixed list | Add a random value to the file before hashing |

Scenarios are described in [application.md](application.md), tests in [the resilience results](../experiments/resilience/README.md).

## Checked on the running network

On the Clique University node, the RPC port was queried without any password:

| Request | Answer |
|---|---|
| `eth_accounts` | Lists the sealing account, unlocked because Clique needs it. Empty on PoW |
| `eth_sign`, `eth_sendTransaction` from the sealing account | Accepted |
| `eth_sendTransaction` from the `issuer` account | Refused, the account is not on the node |
| Any request with a foreign `Host` header | Refused, `invalid host specified` |
| `admin_peers`, `personal_listAccounts`, `clique_getSigners`, `miner_stop` | Not available |

Someone who reaches this port could spend the funds of the sealing account, but could not issue or revoke a diploma. The ports are open on this computer only.
