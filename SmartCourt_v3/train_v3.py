"""Train and export SmartCourt v3 pure-pose browser-native stroke ensemble.

Uses the participant-disjoint THETIS split (37 train / 8 validation / 10 test):
- Keeps frozen v1 temporal CNN (shot_cnn) and v2 phase-normalized CNN (phase_cnn).
- Fits PCA-whitened RBF kernel ridge classifiers on:
  1. body trajectory & quantile descriptor (1560-d)
  2. canonicalized 3D biomechanical angle, spacing, and velocity descriptor (183-d)
- Hyperparameters were selected strictly on the 8-player validation split.
- Evaluates once on the held-out 10-player test benchmark (360 clips).
"""

import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from scipy.linalg import solve
from scipy.spatial.distance import cdist
from sklearn.decomposition import PCA
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

V2_DIR = Path(__file__).resolve().parent.parent / "SmartCourt_v2"
sys.path.insert(0, str(V2_DIR))
from network import logits_numpy  # noqa: E402
from strokes import body, standard_scores  # noqa: E402

# Validation-selected v3 hyperparameters
KERNEL_WEIGHTS = (0.30, 0.70)
GAMMA = 2.0
REGULARIZATION = 0.30
BLEND = (0.15, 0.35, 0.50)
DESC_COMPONENTS = 140
BIO_COMPONENTS = 100


def biomech_features(pose: np.ndarray) -> np.ndarray:
    """Compute handedness-canonicalized 3D biomechanical summary descriptor (183-d)."""
    p = np.array(pose, dtype=np.float32, copy=True)
    detected = np.any(p[:, :, -1] > 0, axis=1)
    if not detected.any():
        return np.zeros(183, np.float32)

    time = np.arange(len(p))
    for j in range(p.shape[1]):
        good = detected & (p[:, j, -1] > 0.3)
        if not good.any():
            good = detected
        for c in range(6):
            p[:, j, c] = np.interp(time, time[good], p[good, j, c])

    midhip = p[:, [13, 14], :3].mean(1, keepdims=True)
    midsh = p[:, [1, 2], :3].mean(1, keepdims=True)
    torso = float(
        np.maximum(
            np.median(np.linalg.norm((midsh - midhip)[detected, 0], axis=1)),
            0.15,
        )
    )
    w = (p[:, :, :3] - midhip) / torso

    exc = np.linalg.norm(w[:, [5, 6]] - np.median(w[:, [5, 6]], axis=0), axis=-1).sum(0)
    left_dom = bool(exc[0] > exc[1])
    wc = w.copy()
    if left_dom:
        wc = wc[:, [0] + [i for j in range(1, 23, 2) for i in (j + 1, j)]].copy()
        wc[:, :, 0] *= -1.0

    def ang(a: int, b: int, c: int) -> np.ndarray:
        u = wc[:, a] - wc[:, b]
        v = wc[:, c] - wc[:, b]
        d = np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1)
        cos = np.where(d > 1e-6, (u * v).sum(-1) / np.maximum(d, 1e-6), 0.0)
        return np.arccos(np.clip(cos, -1.0, 1.0))

    # Dominant side is always 2,4,6,14,16,18; non-dominant is 1,3,5,13,15,17
    angles = np.stack(
        [
            ang(2, 4, 6),
            ang(1, 3, 5),
            ang(14, 2, 4),
            ang(13, 1, 3),
            ang(14, 16, 18),
            ang(13, 15, 17),
        ],
        axis=1,
    )
    sh_vec = wc[:, 2] - wc[:, 1]
    hip_vec = wc[:, 14] - wc[:, 13]
    dom_wri = wc[:, 6]
    ndom_wri = wc[:, 5]
    dom_rel_sh = dom_wri - wc[:, 2]
    ndom_rel_sh = ndom_wri - wc[:, 1]
    wri_dist = np.linalg.norm(dom_wri - ndom_wri, axis=-1, keepdims=True)
    dom_vel = np.diff(dom_wri, axis=0, prepend=dom_wri[:1])
    dom_spd = np.linalg.norm(dom_vel, axis=-1, keepdims=True)

    travel = np.linalg.norm(np.diff(wc[:, [3, 4, 5, 6], :2], axis=0), axis=-1).mean(1)
    phase = np.r_[0.0, np.cumsum(np.minimum(travel, np.quantile(travel, 0.9)) + 0.035)]
    phase /= phase[-1]

    ts = np.concatenate(
        [angles, sh_vec, hip_vec, dom_rel_sh, ndom_rel_sh, wri_dist, dom_vel, dom_spd],
        axis=1,
    )
    target_t = np.linspace(0.0, 1.0, 24)
    uniq, uidx = np.unique(phase, return_index=True)
    ts_norm = np.stack(
        [np.interp(target_t, uniq, ts[uidx, c]) for c in range(ts.shape[1])], axis=1
    )

    exc_sum = float(exc.sum() + 1e-4)
    return np.concatenate(
        [
            np.stack([chunk.mean(0) for chunk in np.array_split(ts_norm, 6)]).ravel(),
            ts_norm.min(0),
            ts_norm.max(0),
            [1.0 if left_dom else 0.0, float(exc[0] / exc_sum), float(exc[1] / exc_sum)],
        ]
    ).astype(np.float32)


def fit_projection(data: np.ndarray, train_mask: np.ndarray, n_comp: int):
    center = data[train_mask].mean(0).astype(np.float32)
    scale = np.maximum(data[train_mask].std(0), 0.08).astype(np.float32)
    pca = PCA(
        n_components=min(n_comp, data.shape[1]),
        svd_solver="randomized",
        random_state=250,
    ).fit((data[train_mask] - center) / scale)
    proj = (
        (pca.components_.T / scale[:, None])
        / np.maximum(pca.explained_variance_, 0.01) ** 0.22
    ).astype(np.float32)
    emb = ((data - center) @ proj).astype(np.float32)
    refs = emb[train_mask].astype(np.float32)
    dists = cdist(emb, refs, "sqeuclidean")
    dist_scale = float(np.median(dists[train_mask]))
    return dists / dist_scale, dict(
        center=center, proj=proj, refs=refs, dist_scale=dist_scale
    )


def build(work: Path, v2_model: Path, out: Path, public_out: Path | None = None):
    out.mkdir(parents=True, exist_ok=True)
    rows = json.loads((work / "manifest.json").read_text())
    labels = json.loads((v2_model / "labels.json").read_text())

    with np.load(v2_model / "shot_cnn.npz") as f:
        old = {k: f[k].astype(np.float32) for k in f.files}
    with np.load(v2_model / "phase_cnn.npz") as f:
        new = {k: f[k].astype(np.float32) for k in f.files}

    is_train = np.array([r["split"] == "train" for r in rows])
    is_val = np.array([r["split"] == "validation" for r in rows])
    is_test = np.array([r["split"] == "test" for r in rows])
    y = np.array([labels.index(r["label"]) for r in rows])

    assert not ({r["player"] for r in rows if r["split"] == "train"} & {r["player"] for r in rows if r["split"] == "test"})
    assert not ({r["player"] for r in rows if r["split"] == "validation"} & {r["player"] for r in rows if r["split"] == "test"})

    old_l, new_l, descs, bios, covs = [], [], [], [], []
    for r in rows:
        stem = Path(r["filename"]).stem
        with np.load(work / "features" / f"{stem}.npz") as d:
            pose = d["pose"]
        x, seq, desc, cov = body(pose)
        old_l.append(standard_scores(logits_numpy(old, x)))
        new_l.append(standard_scores(logits_numpy(new, seq)))
        descs.append(desc.astype(np.float32))
        bios.append(biomech_features(pose))
        covs.append(cov)

    old_l = np.stack(old_l)
    new_l = np.stack(new_l)
    descs = np.stack(descs)
    bios = np.stack(bios)
    covs = np.array(covs)

    d_desc, desc_p = fit_projection(descs, is_train, DESC_COMPONENTS)
    d_bio, bio_p = fit_projection(bios, is_train, BIO_COMPONENTS)

    K = KERNEL_WEIGHTS[0] * np.exp(-GAMMA * d_desc) + KERNEL_WEIGHTS[1] * np.exp(-GAMMA * d_bio)
    targets = np.eye(len(labels), dtype=np.float32)[y[is_train]]
    coef = solve(
        K[is_train] + REGULARIZATION * np.eye(is_train.sum()), targets, assume_a="pos"
    ).astype(np.float32)
    k_scores = standard_scores(K @ coef)

    ensemble = BLEND[0] * old_l + BLEND[1] * new_l + BLEND[2] * k_scores
    preds = ensemble.argmax(1)

    # Pack binary weights in deterministic order
    tensors = {}
    for prefix, w in [("old", old), ("new", new)]:
        for key in ["mean", "scale", "k0", "b0", "k1", "b1", "k2", "b2", "out", "bout"]:
            tensors[f"{prefix}_{key}"] = np.ascontiguousarray(w[key], dtype=np.float32)
    tensors["desc_center"] = np.ascontiguousarray(desc_p["center"], dtype=np.float32)
    tensors["desc_proj"] = np.ascontiguousarray(desc_p["proj"], dtype=np.float32)
    tensors["desc_refs"] = np.ascontiguousarray(desc_p["refs"], dtype=np.float32)
    tensors["bio_center"] = np.ascontiguousarray(bio_p["center"], dtype=np.float32)
    tensors["bio_proj"] = np.ascontiguousarray(bio_p["proj"], dtype=np.float32)
    tensors["bio_refs"] = np.ascontiguousarray(bio_p["refs"], dtype=np.float32)
    tensors["coef"] = np.ascontiguousarray(coef, dtype=np.float32)

    weights_bytes = b"".join(arr.astype("<f4").tobytes() for arr in tensors.values())
    (out / "v3_weights.bin").write_bytes(weights_bytes)

    def metrics_for(mask):
        yt, yp = y[mask], preds[mask]
        return {
            "correct": int((yt == yp).sum()),
            "total": int(mask.sum()),
            "accuracy": float(accuracy_score(yt, yp)),
            "macro_f1": float(f1_score(yt, yp, labels=range(len(labels)), average="macro", zero_division=0)),
        }

    # Reference predictions on the 3 Courtside clips for JS parity unit test
    reference_checks = {}
    for stem in ["p2_foreflat_s1", "p2_serkick_s1", "p26_backhand2h_s1"]:
        matches = [i for i, r in enumerate(rows) if Path(r["filename"]).stem == stem]
        if matches:
            idx = matches[0]
            reference_checks[stem] = {
                "actual": rows[idx]["label"],
                "predicted": labels[int(preds[idx])],
                "scores": [round(float(v), 6) for v in ensemble[idx]],
            }

    model_meta = {
        "name": "SmartCourt v3 Pure-Pose Browser Ensemble",
        "version": "3.0.0",
        "labels": labels,
        "joints": [0, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32],
        "body_inds": [0, 1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17, 18],
        "kernel_weights": list(KERNEL_WEIGHTS),
        "gamma": GAMMA,
        "blend": list(BLEND),
        "desc_dist_scale": desc_p["dist_scale"],
        "bio_dist_scale": bio_p["dist_scale"],
        "shapes": {k: list(v.shape) for k, v in tensors.items()},
        "weights_sha256": hashlib.sha256(weights_bytes).hexdigest(),
        "weights_bytes": len(weights_bytes),
    }
    (out / "v3_model.json").write_text(json.dumps(model_meta, indent=2))
    (out / "labels.json").write_text(json.dumps(labels, indent=2))

    val_m = metrics_for(is_val)
    test_m = metrics_for(is_test)
    results = {
        "model": "SmartCourt v3 pure-pose browser-native ensemble (shot_cnn + phase_cnn + body/biomech RBF)",
        "validation": val_m,
        "test": test_m,
        "baseline_browser_v2_test": {"correct": 243, "total": 360, "accuracy": 0.675, "macro_f1": 0.6699019656828756},
        "full_v2_python_test": {"correct": 265, "total": 360, "accuracy": 0.7361111111111112, "macro_f1": 0.736511947548785},
        "confusion_matrix": confusion_matrix(y[is_test], preds[is_test], labels=range(len(labels))).tolist(),
        "per_class": classification_report(
            y[is_test], preds[is_test], labels=range(len(labels)), target_names=labels, output_dict=True, zero_division=0
        ),
        "reference_checks": reference_checks,
        "hyperparameters": {
            "kernel_weights": list(KERNEL_WEIGHTS),
            "gamma": GAMMA,
            "regularization": REGULARIZATION,
            "blend": list(BLEND),
            "desc_components": DESC_COMPONENTS,
            "bio_components": BIO_COMPONENTS,
        },
        "evaluation_scope": "Same 37/8/10 participant-disjoint THETIS split. Hyperparameters chosen strictly on the 8 validation players; evaluated once on the 10 held-out test players. Pure pose only (no optical flow), identical between offline THETIS poses and browser video upload.",
    }
    (out / "results.json").write_text(json.dumps(results, indent=2))

    with (out / "predictions.csv").open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["file", "player", "actual", "v3_predicted", "coverage"])
        for i in np.where(is_test)[0]:
            w.writerow([rows[i]["filename"], rows[i]["player"], rows[i]["label"], labels[int(preds[i])], round(float(covs[i]), 4)])

    if public_out is not None:
        public_out.mkdir(parents=True, exist_ok=True)
        for fname in ["v3_weights.bin", "v3_model.json", "results.json", "labels.json"]:
            (public_out / fname).write_bytes((out / fname).read_bytes())

    print("Validation:", val_m)
    print("Test:", test_m)
    print("Weights bytes:", len(weights_bytes))
    print("Reference checks:", json.dumps(reference_checks, indent=2))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, default=Path("/Users/rajeshgangireddy/Downloads/work"))
    p.add_argument("--v2-model", type=Path, default=V2_DIR / "model")
    p.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "model")
    p.add_argument(
        "--public-out",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "site/.sites-checkout/public/model-v3",
    )
    a = p.parse_args()
    build(a.work, a.v2_model, a.out, a.public_out)
