# Consensus measurements

Final measurements, taken on 25 December 2026. Raw values are in `results/`. The first series of week 1 is in `results/week1-pow.json` and `results/week1-clique.json`.

| Measure (mean ± standard deviation) | PoW | Clique |
|---|---|---|
| Time between blocks | 5.75 ± 4.85 s (61 intervals, 1 to 21 s) | 5.00 ± 0.00 s (60 intervals) |
| Transaction confirmation | 7.15 ± 4.53 s (20 tx, 1.7 to 18.1 s) | 3.70 ± 1.67 s (20 tx, 1.2 to 5.8 s) |
| CPU, University | 100.2 ± 0.3 % | 0.14 ± 0.12 % |
| CPU, Ministry | 100.3 ± 0.4 % | 0.13 ± 0.12 % |
| CPU, Verifier | 0.27 ± 0.30 % | 0.20 ± 0.17 % |

CPU: 100 % is one full core. PoW has 70 samples per node, Clique 61.

![Block time and confirmation](../figures/consensus.png)

## Conditions

- Apple M5 Pro, 18 cores, 24 GB, Geth 1.11.6 (linux-arm64) in Docker.
- PoW: genesis difficulty `0x100000` (1,048,576), 913,643 to 933,458 during the run, one mining thread on each of the two miners.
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
node measure.mjs pow 60 20         # or: clique. 60 intervals, 20 transactions
```
