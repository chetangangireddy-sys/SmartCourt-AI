"""Train two timing-normalized CNN candidates using development participants."""

import argparse
import json
from pathlib import Path
import numpy as np
from strokes import body
from train import fit, forward
from network import logits_numpy


def run(work, model):
    rows = [
        r
        for r in json.loads((work / "manifest.json").read_text())
        if r["split"] != "test"
    ]
    labels = json.loads((model / "labels.json").read_text())
    samples = []
    for row in rows:
        with np.load(work / "features" / (Path(row["filename"]).stem + ".npz")) as data:
            samples.append(body(data["pose"])[1])
    x = np.stack(samples)
    y = np.array([labels.index(r["label"]) for r in rows])
    t = np.array([r["split"] == "train" for r in rows])
    v = ~t
    mean = x[t].mean((0, 1))
    scale = np.maximum(x[t].std((0, 1)), 0.10)
    norm = np.clip((x - mean) / scale, -6, 6)
    best = -1
    selection = {}
    for seed, width in [(7001, 64), (7717, 96)]:
        params, history = fit(norm[t], y[t], norm[v], y[v], seed, width, 45)
        selection[str(seed)] = {"width": width, "validation_macro_f1": history}
        if max(history) > best:
            best = max(history)
            np.savez_compressed(
                model / "phase_cnn.npz", **params, mean=mean, scale=scale
            )
            selection["chosen"] = {
                "seed": seed,
                "width": width,
                "epoch": int(np.argmax(history) + 1),
                "macro_f1": best,
            }
    with np.load(model / "phase_cnn.npz") as file:
        saved = dict(file)
    selected_params = {k: val for k, val in saved.items() if k not in ["mean", "scale"]}
    check = x[v][:12]
    portable = np.stack([logits_numpy(saved, sample) for sample in check])
    expected = np.asarray(
        forward(selected_params, np.clip((check - mean) / scale, -6, 6))
    )
    np.testing.assert_allclose(portable, expected, rtol=1e-3, atol=1e-3)
    (model / "phase_selection.json").write_text(json.dumps(selection, indent=2))
    print(selection["chosen"], flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, default=Path("work"))
    p.add_argument(
        "--model", type=Path, default=Path(__file__).resolve().parent / "model"
    )
    a = p.parse_args()
    run(a.work, a.model)
