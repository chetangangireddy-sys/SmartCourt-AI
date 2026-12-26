"""Choose pose, video-motion, and CNN blends using validation participants."""

import argparse
import json
from pathlib import Path
import numpy as np
from scipy.linalg import solve
from sklearn.decomposition import PCA
from sklearn.metrics import f1_score
from strokes import body, standard_scores
from motion import summary
from network import logits_numpy


def pairwise(a, b):
    return np.maximum(
        0, np.sum(a * a, axis=-1, keepdims=True) + np.sum(b * b, axis=-1) - 2 * a @ b.T
    )


def project(data, train):
    center = data[train].mean(0)
    scale = np.maximum(data[train].std(0), 0.08)
    pca = PCA(n_components=140, svd_solver="randomized", random_state=250)
    pca.fit((data[train] - center) / scale)
    projection = (pca.components_.T / scale[:, None]) / np.maximum(
        pca.explained_variance_, 0.01
    ) ** 0.22
    embedding = (data - center) @ projection
    references = embedding[train]
    distances = pairwise(embedding, references)
    median = np.median(distances[train])
    return distances / median, dict(
        center=center,
        projection=projection,
        references=references,
        distance_scale=median,
    )


def train(work, model):
    rows = [
        r
        for r in json.loads((work / "manifest.json").read_text())
        if r["split"] != "test"
    ]
    assert not {r["player"] for r in rows if r["split"] == "train"} & {
        r["player"] for r in rows if r["split"] == "validation"
    }
    labels = json.loads((model / "labels.json").read_text())
    with np.load(model / "shot_cnn.npz") as f:
        base = dict(f)
    with np.load(model / "phase_cnn.npz") as f:
        phase = dict(f)
    old_logits, new_logits, poses, maps = [], [], [], []
    for row in rows:
        stem = Path(row["filename"]).stem
        with np.load(work / "features" / (stem + ".npz")) as f:
            x, seq, v, _ = body(f["pose"])
        old_logits.append(logits_numpy(base, x))
        new_logits.append(logits_numpy(phase, seq))
        poses.append(v)
        maps.append(summary(np.load(work / "motion" / (stem + ".npy"))))
    t = np.array([r["split"] == "train" for r in rows])
    v = ~t
    y = np.array([labels.index(r["label"]) for r in rows])
    targets = np.eye(12, dtype="f")[y[t]]
    old = standard_scores(np.stack(old_logits)[v])
    new = standard_scores(np.stack(new_logits)[v])
    ds, export = [], {}
    for name, data in [("body", poses), ("motion", maps)]:
        distances, params = project(np.stack(data), t)
        ds.append(distances)
        export.update({name + "_" + key: value for key, value in params.items()})
    scores = []
    best = -1
    blends = [
        [0, 0, 1],
        [0.15, 0.15, 0.7],
        [0.25, 0.35, 0.4],
        [0.5, 0.5, 0],
        [0, 1, 0],
        [1, 0, 0],
    ]
    for gamma in [0.65, 1.8]:
        for motion_weight in [0, 0.3, 0.6, 1]:
            kernel = (1 - motion_weight) * np.exp(
                -gamma * ds[0]
            ) + motion_weight * np.exp(-gamma * ds[1])
            for regularization in [0.025, 0.2]:
                alpha = solve(
                    kernel[t] + regularization * np.eye(t.sum()),
                    targets,
                    assume_a="pos",
                ).astype("f")
                logits = standard_scores(kernel[v] @ alpha)
                for blend in blends:
                    pred = blend[0] * old + blend[1] * new + blend[2] * logits
                    score = float(
                        f1_score(
                            y[v],
                            pred.argmax(1),
                            labels=range(12),
                            average="macro",
                            zero_division=0,
                        )
                    )
                    trial = dict(
                        gamma=gamma,
                        motion_weight=motion_weight,
                        regularization=regularization,
                        blend=blend,
                        validation_macro_f1=score,
                        validation_accuracy=float(np.mean(pred.argmax(1) == y[v])),
                    )
                    scores.append(trial)
                    if score > best:
                        best = score
                        chosen = trial
                        fitted = dict(
                            coefficients=alpha,
                            gamma=gamma,
                            view_weights=np.array([1 - motion_weight, motion_weight]),
                            blend=np.asarray(blend),
                        )
    np.savez_compressed(model / "hybrid.npz", **export, **fitted)
    selection = dict(
        chosen=chosen,
        original_validation_macro_f1=float(
            f1_score(y[v], old.argmax(1), average="macro")
        ),
        phase_validation_macro_f1=float(f1_score(y[v], new.argmax(1), average="macro")),
        trials=scores,
    )
    (model / "selection.json").write_text(json.dumps(selection, indent=2))
    print(chosen, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--work", type=Path, default=Path("work"))
    parser.add_argument(
        "--model", type=Path, default=Path(__file__).resolve().parent / "model"
    )
    args = parser.parse_args()
    train(args.work, args.model)
