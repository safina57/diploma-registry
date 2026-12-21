# /// script
# requires-python = ">=3.10"
# dependencies = ["matplotlib==3.10.*"]
# ///
"""Draws the graphs from the raw results. Usage: uv run experiments/plots.py"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).parent
OUT = HERE / "figures"
OUT.mkdir(exist_ok=True)
INK, SOFT, GRID = "#1e1f23", "#5b5e66", "#e3e4e8"
BLUE, ORANGE = "#2a78d6", "#eb6834"
plt.rcParams.update({
    "font.family": "sans-serif", "font.size": 10, "text.color": INK, "axes.labelcolor": SOFT,
    "xtick.color": SOFT, "ytick.color": SOFT, "axes.edgecolor": GRID, "axes.spines.top": False,
    "axes.spines.right": False, "axes.grid": True, "grid.color": GRID, "axes.axisbelow": True,
    "svg.hashsalt": "diplomas",
})
load = lambda path: json.loads((HERE / path).read_text())


def save(figure, name):
    figure.savefig(OUT / f"{name}.svg", bbox_inches="tight", metadata={"Date": None})
    figure.savefig(OUT / f"{name}.png", bbox_inches="tight", dpi=160)


def gas():
    rows = load("gas/results/clique.json")["rows"]
    sizes = [r["size"] for r in rows]
    figure, axis = plt.subplots(figsize=(6.4, 3.4))
    one = [r["oneByOneTotal"] / 1e6 for r in rows]
    batch = [r["batch"]["mean"] / 1e6 for r in rows]
    axis.plot(sizes, one, color=BLUE, marker="o", lw=2, label="One by one")
    axis.plot(sizes, batch, color=ORANGE, marker="s", lw=2, label="As a class (Merkle root)")
    axis.annotate(f"{one[-1]:.2f} M", (sizes[-1], one[-1]), xytext=(8, -3), textcoords="offset points", weight="bold")
    axis.annotate(f"{batch[-1]:.2f} M", (sizes[-1], batch[-1]), xytext=(8, -3), textcoords="offset points", weight="bold")
    axis.set(xlabel="Number of diplomas", ylabel="Gas used (millions)", xticks=sizes, ylim=(0, None), xlim=(-2, 112))
    axis.set_xticks([1, 10, 50, 100])
    axis.grid(axis="x", visible=False)
    axis.legend(frameon=False, loc="upper left")
    save(figure, "gas")


def consensus():
    data = {"PoW": load("consensus/results/pow.json"), "Clique": load("consensus/results/clique.json")}
    figure, axes = plt.subplots(1, 2, figsize=(7, 3), sharey=False)
    panels = [("intervals", "blockTimeSeconds", "Time between blocks (s)"), ("delays", "confirmationSeconds", "Transaction confirmation (s)")]
    for axis, (raw, summary, title) in zip(axes, panels):
        for x, (name, colour) in enumerate([("PoW", BLUE), ("Clique", ORANGE)]):
            values = data[name]["raw"][raw]
            # Points are spread sideways only so that they do not hide each other.
            offsets = [((i * 0.618) % 1 - 0.5) * 0.5 for i in range(len(values))]
            axis.scatter([x + o for o in offsets], values, s=16, color=colour, alpha=0.65, linewidths=0)
            mean = data[name]["summary"][summary]["mean"]
            axis.plot([x - 0.33, x + 0.33], [mean, mean], color=INK, lw=2)
            axis.annotate(f"mean {mean:.1f}", (x + 0.35, mean), xytext=(2, -3), textcoords="offset points", fontsize=9)
        axis.set_title(title, fontsize=10, color=INK, loc="left")
        axis.set(xticks=[0, 1], xticklabels=["PoW", "Clique"], xlim=(-0.5, 1.75), ylim=(0, None))
        axis.grid(axis="x", visible=False)
    figure.tight_layout()
    save(figure, "consensus")


gas()
consensus()
