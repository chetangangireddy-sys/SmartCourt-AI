"""Verify the released inference entry point against cached benchmark outputs."""

import csv
import json
import subprocess
import sys
from pathlib import Path
import numpy as np
from predict import predict

ROOT = Path(__file__).resolve().parent


def run(work):
    rows = {
        r["file"]: r for r in csv.DictReader((ROOT / "model/predictions.csv").open())
    }
    examples = []
    for filename in ["p2_foreflat_s1.avi", "p2_serkick_s1.avi"]:
        command = [
            sys.executable,
            str(ROOT / "predict.py"),
            "--video",
            str(work / "rgb" / filename),
            "--pose-model",
            str(work / "pose.task"),
        ]
        result = subprocess.run(command, text=True, capture_output=True, check=True)
        prediction = json.loads(result.stdout)
        row = rows[filename]
        assert prediction["prediction"] == row["v2_prediction"], (
            filename,
            prediction,
            row,
        )
        assert (
            abs(
                prediction["detected_frame_fraction"]
                - float(row["pose_frame_detection_rate"])
            )
            < 1e-6
        )
        examples.append({"file": filename, "dataset_label": row["truth"], **prediction})
    empty = predict(np.zeros((24, 23, 7), "f"), np.zeros(4200, "f"), ROOT / "model")
    assert empty["status"] == "insufficient_pose"
    for name in ["shot_cnn.npz", "phase_cnn.npz", "hybrid.npz"]:
        with np.load(ROOT / "model" / name) as f:
            assert all(np.isfinite(f[k]).all() for k in f), name
    (ROOT / "model/demo_results.json").write_text(json.dumps(examples, indent=2) + "\n")
    print(json.dumps(examples, indent=2))


if __name__ == "__main__":
    run(Path("work"))
