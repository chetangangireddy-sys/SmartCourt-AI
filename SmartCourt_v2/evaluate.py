"""Run the frozen selected model once on the existing test-participant benchmark."""

import argparse
import csv
import hashlib
import json
from pathlib import Path
import numpy as np
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from strokes import classify, body
from network import logits_numpy
from motion import summary


def metrics(truth, pred):
    return dict(
        correct=int(np.sum(truth == pred)),
        total=len(truth),
        accuracy=float(np.mean(truth == pred)),
        macro_f1=float(
            f1_score(truth, pred, labels=range(12), average="macro", zero_division=0)
        ),
    )


def run(work, model):
    manifest = json.loads((model / "manifest.json").read_text())
    labels = json.loads((model / "labels.json").read_text())
    selection = json.loads((model / "selection.json").read_text())
    people = {
        s: {r["player"] for r in manifest if r["split"] == s}
        for s in ["train", "validation", "test"]
    }
    assert all(
        not people[a] & people[b]
        for a, b in [("train", "test"), ("train", "validation"), ("validation", "test")]
    )
    weights = {}
    for key, name in [
        ("original", "shot_cnn.npz"),
        ("phase", "phase_cnn.npz"),
        ("hybrid", "hybrid.npz"),
    ]:
        with np.load(model / name) as f:
            weights[key] = dict(f)
    selected_hash = {
        name: hashlib.sha256((model / name).read_bytes()).hexdigest()
        for name in ["shot_cnn.npz", "phase_cnn.npz", "hybrid.npz", "selection.json"]
    }
    rows = []
    truth = []
    predicted = []
    old = []
    coverage = []
    for row in manifest:
        if row["split"] != "test":
            continue
        stem = Path(row["filename"]).stem
        with np.load(work / "features" / (stem + ".npz")) as data:
            pose = data["pose"]
        maps = np.load(work / "motion" / (stem + ".npy"))
        scores, c = classify(pose, summary(maps), **weights)
        base = logits_numpy(weights["original"], body(pose)[0]).argmax()
        y = labels.index(row["label"])
        p = int(scores.argmax())
        truth.append(y)
        predicted.append(p)
        old.append(base)
        coverage.append(c)
        rows.append(
            [row["player"], row["filename"], row["label"], labels[p], labels[base], c]
        )
    truth = np.array(truth)
    predicted = np.array(predicted)
    old = np.array(old)
    coverage = np.array(coverage)
    assert len(rows) == 360
    original = json.loads((model / "original_results.json").read_text())
    assert metrics(truth, old)["correct"] == original["test_cnn"]["correct"]
    accepted = coverage >= 0.5
    result = dict(
        model="SmartCourt v2 temporal pose and video-motion ensemble",
        selected=selection["chosen"],
        labels=labels,
        test_v2=metrics(truth, predicted),
        test_original=metrics(truth, old),
        confusion_matrix=confusion_matrix(truth, predicted, labels=range(12)).tolist(),
        per_class=classification_report(
            truth,
            predicted,
            labels=range(12),
            target_names=labels,
            output_dict=True,
            zero_division=0,
        ),
        original_confusion_matrix=confusion_matrix(
            truth, old, labels=range(12)
        ).tolist(),
        split={
            s: dict(
                players=sorted(people[s]), clips=sum(r["split"] == s for r in manifest)
            )
            for s in people
        },
        quality_gate=dict(
            minimum_pose_frame_fraction=0.5,
            accepted=int(accepted.sum()),
            total=len(rows),
            correct_including_abstentions=int(np.sum((truth == predicted) & accepted)),
        ),
        model_sha256_before_evaluation=selected_hash,
        evaluation_scope="Same 10 test players as v1. Earlier test errors motivated model development. Only validation scores selected the v2 checkpoint and blend. This benchmark is reused and new external phone footage is required for independent confirmation.",
    )
    with (model / "predictions.csv").open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "player",
                "file",
                "truth",
                "v2_prediction",
                "original_prediction",
                "pose_frame_detection_rate",
            ]
        )
        writer.writerows(rows)
    (model / "results.json").write_text(json.dumps(result, indent=2))
    print(
        json.dumps(
            {k: result[k] for k in ["test_v2", "test_original", "selected"]}, indent=2
        )
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, default=Path("work"))
    p.add_argument(
        "--model", type=Path, default=Path(__file__).resolve().parent / "model"
    )
    a = p.parse_args()
    run(a.work, a.model)
