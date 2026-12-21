# Resilience tests

Run once on each network on 25 December 2026. Full logs: [pow.txt](results/pow.txt) and [clique.txt](results/clique.txt).

`run.mjs` sends a diploma during each failure, then reads the state of every node: block, hash, peers, waiting transactions and the contract's answer.

| Test | PoW | Clique |
|---|---|---|
| 1. Verifier stopped, then restarted | Synchronised in 10 s | Synchronised in 10 s |
| 2. Verifier unplugged, then plugged back | 46 s cut, synchronised in 17 s | 28 s cut, synchronised in 1 s |
| 3. University alone against the two others | Two chains, 11 blocks against 2. The 2 blocks were replaced | University stopped after 1 block, which was replaced |
| 4. One producer stopped | Slower: 3 blocks in 60 s instead of 13 | Same rate: 8 blocks in 40 s |
| 4. Two producers stopped | No block. Waiting diploma confirmed 15 s after the restart | No block. Confirmed 13 s after the restart |

In the Clique partition, the diploma was valid on the University, then unknown everywhere just after reconnection, then valid again once its transaction was included in a new block.

## Run again

```sh
cd network && ./net.sh up clique       # or: pow
cd ../experiments/resilience && npm install
node run.mjs clique
```

By hand: `./net.sh split pow university` cuts one node off, `./net.sh join pow` reconnects all the nodes. The winner of a PoW partition depends on chance.
