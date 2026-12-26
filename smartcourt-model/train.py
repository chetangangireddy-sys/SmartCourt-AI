"""Train on participant-disjoint THETIS clips. Select checkpoints using validation macro F1."""

import argparse, csv, json
from pathlib import Path
import numpy as np
import jax
import jax.numpy as jnp
from sklearn.metrics import f1_score, confusion_matrix, classification_report
from network import features, logits_numpy


def forward(params, x):
    h = x
    for i in range(3):
        h = jax.nn.relu(
            jax.lax.conv_general_dilated(
                h,
                params[f"k{i}"],
                (1,),
                "SAME",
                dimension_numbers=("NWC", "WIO", "NWC"),
            )
            + params[f"b{i}"]
        )
        if i < 2:
            h = h.reshape(h.shape[0], h.shape[1] // 2, 2, h.shape[2]).max(2)
    h = jnp.concatenate(
        [
            h.reshape(h.shape[0], 3, -1, h.shape[-1]).mean(2).reshape(h.shape[0], -1),
            h.max(1),
        ],
        axis=1,
    )
    return h @ params["out"] + params["bout"]


def fit(x, y, vx, vy, seed, width, epochs):
    rng = np.random.default_rng(seed)

    def weights(shape, fan):
        return jnp.array(rng.normal(0, (2 / fan) ** 0.5, shape).astype("f"))

    params = {}
    prev = x.shape[-1]
    for i, k in enumerate([3, 3, 3]):
        params[f"k{i}"] = weights((k, prev, width), k * prev)
        params[f"b{i}"] = jnp.zeros(width)
        prev = width
    params["out"] = weights((4 * width, 12), 4 * width)
    params["bout"] = jnp.zeros(12)
    m = jax.tree.map(jnp.zeros_like, params)
    v = jax.tree.map(jnp.zeros_like, params)

    @jax.jit
    def step(p, m, v, x, y, t, lr):
        def loss(p):
            logp = jax.nn.log_softmax(forward(p, x))
            return -(
                0.96 * logp[jnp.arange(len(y)), y] + 0.04 * logp.mean(1)
            ).mean() + 0.00008 * sum(
                jnp.sum(a * a)
                for key, a in p.items()
                if key.startswith("k") or key == "out"
            )

        grads = jax.grad(loss)(p)
        m = jax.tree.map(lambda a, g: 0.9 * a + 0.1 * g, m, grads)
        v = jax.tree.map(lambda a, g: 0.999 * a + 0.001 * g * g, v, grads)
        p = jax.tree.map(
            lambda a, b, c: (
                a - lr * b / (1 - 0.9**t) / (jnp.sqrt(c / (1 - 0.999**t)) + 1e-8)
            ),
            p,
            m,
            v,
        )
        return p, m, v

    evaluate = jax.jit(forward)
    best = -1
    ret = None
    history = []
    t = 0
    for epoch in range(1, epochs + 1):
        order = rng.permutation(len(y))
        order = np.resize(order, ((len(order) + 31) // 32) * 32)
        for ids in order.reshape(-1, 32):
            batch = x[ids].copy()
            # Bounded time shift, amplitude and channel noise on training examples only.
            for i, shift in enumerate(rng.integers(-2, 3, len(ids))):
                batch[i] = batch[
                    i, np.clip(np.arange(batch.shape[1]) + shift, 0, batch.shape[1] - 1)
                ]
            batch *= rng.uniform(0.9, 1.1, (len(ids), 1, 1)).astype("f")
            batch += rng.normal(0, 0.035, batch.shape).astype("f")
            t += 1
            params, m, v = step(
                params,
                m,
                v,
                batch,
                y[ids],
                jnp.float32(t),
                jnp.float32(0.0002 + 0.0008 * (1 + np.cos(np.pi * epoch / epochs)) / 2),
            )
        pred = np.array(evaluate(params, vx)).argmax(1)
        score = f1_score(
            vy, pred, labels=np.arange(12), average="macro", zero_division=0
        )
        history.append(float(score))
        if epoch % 10 == 0 or epoch == 1:
            print(
                f"Width {width}, epoch {epoch}/{epochs}, validation macro F1 {score:.3f}",
                flush=True,
            )
        if score > best:
            best = score
            ret = {k: np.array(v) for k, v in params.items()}
    return ret, history


def train(work, out, epochs):
    out.mkdir(parents=True, exist_ok=True)
    rows = json.loads((work / "manifest.json").read_text())
    classes = sorted({r["label"] for r in rows})
    player_splits = {(row["player"], row["split"]) for row in rows}
    if len(player_splits) != len({row["player"] for row in rows}):
        raise ValueError("A player is assigned to multiple splits")
    if len(rows) != len({row["filename"] for row in rows}):
        raise ValueError("Duplicate input clip")
    X = []
    Y = []
    cov = []
    pixels = []
    for r in rows:
        d = np.load(work / "features" / (Path(r["filename"]).stem + ".npz"))
        x, c = features(d["pose"])
        X.append(x)
        Y.append(classes.index(r["label"]))
        cov.append(c)
        # Same low-resolution appearance/motion recipe, on this experiment's split.
        g = (
            d["pixels"][
                np.rint(np.linspace(0, len(d["pixels"]) - 1, 16)).astype(int)
            ].astype("f")
            / 255
        )
        diff = np.abs(np.diff(g, axis=0))
        pixels.append(np.r_[g.ravel(), diff.mean(0).ravel(), diff.max(0).ravel()])
    X = np.stack(X)
    Y = np.array(Y)
    cov = np.array(cov)
    pixels = np.stack(pixels)
    train, val, test = [
        np.array([r["split"] == s for r in rows])
        for s in ["train", "validation", "test"]
    ]
    mean = X[train].mean((0, 1))
    scale = np.maximum(X[train].std((0, 1)), 0.12)
    norm = np.clip((X - mean) / scale, -6, 6)
    history = {}
    best = -1
    for seed, width in [(314, 48), (271, 72)]:
        p, h = fit(norm[train], Y[train], norm[val], Y[val], seed, width, epochs)
        history[str(width)] = h
        if max(h) > best:
            best = max(h)
            chosen = p
            selected = {
                "width": width,
                "seed": seed,
                "epoch": int(np.argmax(h)) + 1,
                "validation_macro_f1": best,
            }
    w = {**chosen, "mean": mean, "scale": scale}
    np.savez_compressed(out / "shot_cnn.npz", **w)
    # Reopen the released weights and run its actual portable inference path.
    with np.load(out / "shot_cnn.npz") as saved:
        logits = np.stack([logits_numpy(saved, x) for x in X[test]])
    np.testing.assert_allclose(
        logits, np.asarray(forward(chosen, norm[test])), rtol=1e-3, atol=1e-3
    )
    pred = logits.argmax(1)
    truth = Y[test]
    import cv2

    cv2.setRNGSeed(2026)
    cv2.setNumThreads(2)
    rf = cv2.ml.RTrees_create()
    rf.setMaxDepth(18)
    rf.setMinSampleCount(2)
    rf.setTermCriteria((cv2.TERM_CRITERIA_MAX_ITER, 300, 0))
    rf.train(pixels[train].astype("f"), cv2.ml.ROW_SAMPLE, Y[train].astype("i"))
    _, rr = rf.predict(pixels[test].astype("f"))
    rr = rr.ravel().astype(int)
    score = lambda y, p: dict(
        correct=int((y == p).sum()),
        total=len(y),
        accuracy=float((y == p).mean()),
        macro_f1=float(
            f1_score(y, p, labels=np.arange(12), average="macro", zero_division=0)
        ),
    )
    result = {
        "selected": selected,
        "labels": classes,
        "test_cnn": score(truth, pred),
        "test_rgb_random_forest": score(truth, rr),
        "split": {},
        "confusion_matrix": confusion_matrix(truth, pred, labels=range(12)).tolist(),
        "per_class": classification_report(
            truth,
            pred,
            labels=range(12),
            target_names=classes,
            output_dict=True,
            zero_division=0,
        ),
    }
    for s, mask in zip(["train", "validation", "test"], [train, val, test]):
        subjects = sorted({r["player"] for r in rows if r["split"] == s})
        result["split"][s] = dict(
            players=subjects,
            clips=int(mask.sum()),
            pose_frame_detection_rate=float(cov[mask].mean()),
            clips_without_pose=int((cov[mask] == 0).sum()),
        )
    accepted = cov[test] >= 0.5
    result["video_quality_gate"] = {
        "minimum_fraction": 0.5,
        "accepted": int(accepted.sum()),
        "total": int(test.sum()),
        "correct_including_abstentions_as_misses": int(
            ((truth == pred) & accepted).sum()
        ),
        "accepted_only": score(truth[accepted], pred[accepted])
        if accepted.any()
        else None,
    }
    ix = np.where(test)[0]
    with (out / "predictions.csv").open("w") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "player",
                "file",
                "truth",
                "cnn_prediction",
                "baseline_prediction",
                "pose_frame_detection_rate",
            ]
        )
        for j, i in enumerate(ix):
            writer.writerow(
                [
                    rows[i]["player"],
                    rows[i]["filename"],
                    classes[Y[i]],
                    classes[pred[j]],
                    classes[rr[j]],
                    cov[i],
                ]
            )
    for name, data in [
        ("results", result),
        ("validation_history", history),
        ("manifest", rows),
        ("labels", classes),
    ]:
        (out / (name + ".json")).write_text(json.dumps(data, indent=2) + "\n")
    print(
        json.dumps(
            {k: result[k] for k in ["selected", "test_cnn", "test_rgb_random_forest"]}
        ),
        flush=True,
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, default=Path("work"))
    p.add_argument("--output", type=Path, default=Path("model"))
    p.add_argument("--epochs", type=int, default=65)
    a = p.parse_args()
    train(a.work, a.output, a.epochs)
