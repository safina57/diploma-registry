# Consensus measurements

First measurements of week 1, taken on 24 December 2026. Raw values are in `results/`.

| Measure (mean ± standard deviation) | PoW | Clique |
|---|---|---|
| Time between blocks | 4.82 ± 4.38 s (34 intervals, 1 to 18 s) | 5.00 ± 0.00 s (30 intervals) |
| Transaction confirmation | 5.99 ± 4.05 s (15 tx, 1.1 to 14.3 s) | 3.78 ± 1.45 s (15 tx, 1.4 to 5.8 s) |
| CPU, University | 100.4 ± 0.3 % | 0.14 ± 0.15 % |
| CPU, Ministry | 100.4 ± 0.3 % | 0.11 ± 0.13 % |
| CPU, Verifier | 0.31 ± 0.28 % | 0.19 ± 0.15 % |

CPU: 100 % is one full core. PoW has 29 samples per node, Clique 31.

## Conditions

- Apple M5 Pro, 18 cores, 24 GB, Geth 1.11.6 (linux-arm64) in Docker.
- PoW: genesis difficulty `0x100000` (1,048,576), 967,231 to 981,006 during the run, one mining thread on each of the two miners.
- Clique: period 5 s, three signers.
- Both networks ran at the same time. Other containers were also running on the machine.

## Method

- Block time: difference between the timestamps of consecutive blocks, in whole seconds.
- Confirmation: from sending to the University node until the Verifier node returns the receipt (one block). Transactions are sent at random moments, one at a time.
- CPU: `docker stats`, sampled every few seconds during the run.

## Limits

The PoW block time depends on the difficulty chosen and on the machine. The difficulty was still rising slowly, so a longer run would give slower blocks. The close averages of the two networks come from these settings, not from the mechanisms themselves.

## Run again

```sh
cd network && ./net.sh up pow      # or: clique
cd ../experiments/consensus && npm install
node measure.mjs pow               # or: clique
```
