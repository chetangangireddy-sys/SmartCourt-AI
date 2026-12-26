"""Generate the readable comparison, printable evidence sheet and confusion matrix."""

from collections import Counter, defaultdict
import csv
import json
from pathlib import Path
import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors

ROOT = Path(__file__).resolve().parent
NAMES = {
    "backhand": "Backhand",
    "backhand2hands": "Two-handed backhand",
    "backhand_slice": "Backhand slice",
    "backhand_volley": "Backhand volley",
    "flat_service": "Flat serve",
    "forehand_flat": "Flat forehand",
    "forehand_openstands": "Open-stance forehand",
    "forehand_slice": "Forehand slice",
    "forehand_volley": "Forehand volley",
    "kick_service": "Kick serve",
    "slice_service": "Slice serve",
    "smash": "Smash",
}


def family(label):
    if label.startswith("forehand"):
        return "Forehand"
    if label.startswith("backhand"):
        return "Backhand"
    if label.endswith("service"):
        return "Serve"
    return "Smash"


def run():
    result = json.loads((ROOT / "model/results.json").read_text())
    labels = result["labels"]
    rows = list(csv.DictReader((ROOT / "model/predictions.csv").open()))
    m = np.array(result["confusion_matrix"])
    old = np.array(result["original_confusion_matrix"])
    current = result["test_v2"]
    before = result["test_original"]
    assert len(rows) == 360 and np.all(m.sum(1) == 30)
    assert sum(r["truth"] == r["v2_prediction"] for r in rows) == current["correct"]
    coarse = sum(family(r["truth"]) == family(r["v2_prediction"]) for r in rows)
    individual = defaultdict(list)
    improvements = defaultdict(list)
    for r in rows:
        correct = r["truth"] == r["v2_prediction"]
        individual[r["player"]].append(correct)
        improvements[r["player"]].append(
            int(correct) - int(r["truth"] == r["original_prediction"])
        )
    p = np.array([np.mean(v) for _, v in sorted(individual.items())])
    differences = np.array([np.mean(v) for _, v in sorted(improvements.items())])
    rng = np.random.default_rng(5809)
    draws = rng.integers(0, len(p), (10000, len(p)))
    interval = np.quantile(p[draws].mean(1), [0.025, 0.975])
    paired = np.quantile(differences[draws].mean(1), [0.025, 0.975])
    result["secondary_family_accuracy"] = dict(
        correct=coarse, total=360, accuracy=coarse / 360
    )
    result["player_bootstrap"] = dict(
        replicates=10000,
        seed=5809,
        accuracy_interval=interval.tolist(),
        accuracy_difference_interval=paired.tolist(),
    )
    (ROOT / "model/results.json").write_text(json.dumps(result, indent=2) + "\n")
    report = f"""# SmartCourt v2 · stroke recognition

The frozen v2 classifier correctly identified **{current["correct"]} / 360 clips ({current["accuracy"]:.1%})**, with macro F1 **{current["macro_f1"]:.3f}**, across 12 THETIS stroke labels.

| Metric | Original CNN | Version 2 |
| --- | ---: | ---: |
| Exact stroke accuracy | {before["accuracy"]:.1%} | {current["accuracy"]:.1%} |
| Macro F1 | {before["macro_f1"]:.3f} | {current["macro_f1"]:.3f} |
| Correct predictions | {before["correct"]} / 360 | {current["correct"]} / 360 |

The difference in accuracy was **{100 * (current["accuracy"] - before["accuracy"]):+.1f} percentage points**. Aggregating predictions into forehand, backhand, serve and smash gave {coarse} / 360 correct ({coarse / 360:.1%}). Exact recognition of all 12 labels is the primary result.

## What changed

Version 2 uses the frozen original CNN, a second CNN trained on smoother and time-normalized pose trajectories, and a classifier using body poses and image motion. The final mix was selected by validation macro F1. The selected blend is recorded in model/selection.json, along with every candidate. The video motion branch uses differences between frames and optical flow in a body-centered crop. No racket or ball detector is trained.

## Per-stroke comparison

| Stroke | Original correct / 30 | Version 2 correct / 30 | V2 precision | V2 recall | V2 F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
"""
    for i, key in enumerate(labels):
        d = result["per_class"][key]
        report += f"| {NAMES[key]} | {old[i, i]} | {m[i, i]} | {d['precision']:.3f} | {d['recall']:.3f} | {d['f1-score']:.3f} |\n"
    errors = Counter(
        (r["truth"], r["v2_prediction"])
        for r in rows
        if r["truth"] != r["v2_prediction"]
    )
    report += "\n## Frequent remaining errors\n\n"
    for (a, b), count in errors.most_common(5):
        report += f"- {NAMES[a]} predicted as {NAMES[b]} in {count} clips.\n"
    report += f"""
## Evaluation protocol

All 1,980 THETIS RGB clips are assigned by participant. Training has 37 people / 1,332 clips, validation has 8 / 288, and the test benchmark has 10 / 360. Each test stroke has 30 clips. All three repetitions by any player stay in one split. No test player appears in a fitted training component.

The new CNN's checkpoint and the kernel classifier's preprocessing, hyperparameters and blend are chosen using development data. Centering, scaling, PCA, and kernel references are fitted on training data. Model hashes were recorded before v2 test inference. The restored original CNN reproduced its {before["correct"]} / 360 result on the rebuilt features.

**The ten test players were used in the previous release.** Its errors informed the direction of v2 development. This is a repeated benchmark, and the result needs independent confirmation on newly collected phone footage. No v2 test scores were used to choose a second version of the blend.

The sampled test-player accuracies range from {min(p):.1%} to {max(p):.1%}. A descriptive 95% player-bootstrap interval is {interval[0]:.1%} to {interval[1]:.1%}. The paired interval for the accuracy difference is {100 * paired[0]:+.1f} to {100 * paired[1]:+.1f} percentage points. These intervals resample the ten test players, and do not account for development informed by the earlier benchmark.

The quality gate accepts a clip with a detected pose in at least half of sampled frames. It accepted {result["quality_gate"]["accepted"]} / 360 clips and produced {result["quality_gate"]["correct_including_abstentions"]} correct labels when abstentions count as unsuccessful outputs. Rank scores are uncalibrated.

## Scope of the claim

These results measure action recognition on controlled recordings already trimmed to one stroke. Phone-video accuracy, ball speed, placement, continuous-rally segmentation, joint-angle accuracy, and coaching benefit each need separate data and evaluation. MediaPipe supplies estimated 3D coordinates. This project has not measured their depth or angle error.

## Next independent test

Freeze this release before collecting new footage. Score permitted phone recordings from players absent from THETIS. Use independent stroke labels and report the full confusion matrix, accuracy, macro F1, and rejected-clip counts by camera view.

## Sources

THETIS dataset and documentation. https://github.com/THETIS-dataset/dataset

Google Pose Landmarker documentation. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
"""
    (ROOT / "MODEL_CARD.md").write_text(report)
    fig, ax = plt.subplots(figsize=(10.8, 8.2))
    cmap = LinearSegmentedColormap.from_list(
        "court", ["#f5f3eb", "#bce1bd", "#4b9671", "#143d30"]
    )
    ax.imshow(m, cmap=cmap, vmin=0, vmax=30)
    ax.set_xticks(
        range(12), [NAMES[k] for k in labels], rotation=44, ha="right", fontsize=9
    )
    ax.set_yticks(range(12), [NAMES[k] for k in labels], fontsize=9)
    for (i, j), value in np.ndenumerate(m):
        if value:
            ax.text(
                j,
                i,
                str(value),
                ha="center",
                va="center",
                color="white" if value > 18 else "#173c2f",
                fontsize=10,
            )
    ax.set_xlabel("Predicted stroke")
    ax.set_ylabel("Dataset label")
    ax.set_title(
        "SmartCourt v2 · repeated THETIS benchmark\n10 test players · 30 clips per stroke",
        fontsize=15,
        pad=16,
    )
    fig.tight_layout()
    fig.savefig(ROOT / "confusion.png", dpi=170)
    plt.close(fig)
    for suffix in ["", "-Bold"]:
        pdfmetrics.registerFont(
            TTFont(
                "Court" + suffix,
                "/usr/share/fonts/truetype/dejavu/DejaVuSans" + suffix + ".ttf",
            )
        )
    c = canvas.Canvas(str(ROOT / "SmartCourt_v2_Results.pdf"), pagesize=(612, 792))
    c.setTitle("SmartCourt v2 | Stroke recognition results")

    def rect(x, y, w, h, color):
        c.setFillColor(colors.HexColor(color))
        c.rect(x, y, w, h, fill=1, stroke=0)

    def text(x, y, value, size=10, color="#16382a", bold=False):
        c.setFillColor(colors.HexColor(color))
        c.setFont("Court-Bold" if bold else "Court", size)
        c.drawString(x, y, value)

    rect(0, 0, 612, 792, "#f5f3e9")
    rect(0, 651, 612, 141, "#10352b")
    text(36, 753, "SMARTCOURT  /  VERSION 2", 10, "#c2ed6e", True)
    text(36, 709, "A closer look at every stroke", 26, "#ffffff", True)
    text(36, 681, "Measured comparison on the THETIS video benchmark", 11, "#d8e8d7")
    for x, value, label in [
        (36, f"{current['accuracy']:.1%}", "12-stroke accuracy"),
        (220, f"{current['macro_f1']:.3f}", "Macro F1"),
        (
            406,
            f"{100 * (current['accuracy'] - before['accuracy']):+.1f} pp",
            "Change from original",
        ),
    ]:
        text(x, 607, value, 28, bold=True)
        text(x, 588, label, 10)
    text(36, 548, "Correct predictions out of 30", 15, bold=True)
    rect(350, 548, 9, 5, "#b6bcae")
    text(364, 546, "Original", 9)
    rect(450, 548, 9, 5, "#267454")
    text(464, 546, "Version 2", 9)
    text(484, 529, "V1", 8)
    text(534, 529, "V2", 8)
    for i, key in enumerate(labels):
        y = 520 - i * 20
        text(36, y, NAMES[key], 10)
        rect(216, y + 2, 258, 4, "#e2e5d9")
        rect(216, y + 2, 258 * old[i, i] / 30, 4, "#b6bcae")
        rect(216, y - 4, 258 * m[i, i] / 30, 4, "#267454")
        text(491, y, str(old[i, i]), 9)
        text(540, y, str(m[i, i]), 9, bold=True)
    rect(36, 282, 540, 1, "#b3c1ab")
    text(36, 260, "What changed", 13, bold=True)
    lines = [
        "A second CNN normalizes movement timing. Video motion adds image information",
        "around the body. Validation scores select how these models are combined.",
        f"The original model scored {before['accuracy']:.1%}. Version 2 correctly labels {current['correct']} of 360 clips.",
    ]
    for i, line in enumerate(lines):
        text(36, 241 - i * 15, line, 10)
    text(36, 178, "How to interpret the result", 13, bold=True)
    lines = [
        "Training uses 37 players and validation uses 8. The 10 test players are shared",
        "with the original release. Earlier errors informed development of this version.",
        "This repeated benchmark requires confirmation on new phone recordings.",
        "Input clips contain one stroke. Ball speed, placement, and coaching benefit",
        "need separate evaluations.",
    ]
    for i, line in enumerate(lines):
        text(36, 159 - i * 15, line, 10)
    text(36, 54, "THETIS dataset  |  github.com/THETIS-dataset/dataset", 8.5)
    text(
        36,
        39,
        "Predictions, split assignments, model weights, and training history accompany this sheet.",
        8.5,
    )
    c.showPage()
    c.save()
    print(
        json.dumps(
            {"current": current, "before": before, "family_accuracy": coarse / 360},
            indent=2,
        )
    )


if __name__ == "__main__":
    run()
