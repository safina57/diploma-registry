# Experiments

| Folder | Question | Run again |
|---|---|---|
| [consensus](consensus/README.md) | How do PoW and Clique compare in speed and CPU? | `node measure.mjs <net> 60 20`, about 6 minutes |
| [gas](gas/README.md) | What do 1, 10, 50 and 100 diplomas cost, one by one or as a class? | `npm run gas:<net>` in `blockchain`, about 1 minute |
| [resilience](resilience/README.md) | What happens when nodes stop or are cut off? | `node run.mjs <net>`, 4 to 7 minutes |

`<net>` is `pow` or `clique`. The network must be running, and the contract deployed for the last two. Do not run them at the same time on one network: they share the `issuer` account.

Graphs: `uv run experiments/plots.py` reads the results and writes `figures/`. It needs [uv](https://docs.astral.sh/uv/), which installs matplotlib by itself.
