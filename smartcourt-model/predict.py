"""Classify one trimmed tennis stroke from a video using the released CNN weights."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np
from network import features, logits_numpy

ROOT = Path(__file__).resolve().parent
POSE_SHA256 = "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a"
POSE_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"


def ensure_pose(path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".download")
        subprocess.run(
            ["curl", "-fsSL", "--retry", "2", POSE_URL, "-o", str(tmp)], check=True
        )
        if hashlib.sha256(tmp.read_bytes()).hexdigest() != POSE_SHA256:
            raise ValueError("Unexpected MediaPipe model checksum")
        tmp.replace(path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != POSE_SHA256:
        raise ValueError("Unexpected MediaPipe model checksum")
    return path


def predict(pose, model):
    with np.load(model / "shot_cnn.npz") as weights:
        sequence, coverage = features(pose)
        if coverage < 0.5:
            return {"status": "insufficient_pose", "detected_frame_fraction": coverage}
        logits = logits_numpy(weights, sequence)
    labels = json.loads((model / "labels.json").read_text())
    probs = np.exp(logits - logits.max())
    probs /= probs.sum()
    return {
        "status": "ok",
        "detected_frame_fraction": coverage,
        "top_three": [
            {"stroke": labels[k], "softmax_score": round(float(probs[k]), 6)}
            for k in np.argsort(-probs)[:3]
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument(
        "--video",
        type=Path,
        help="Trim clip to one visible player performing one stroke",
    )
    source.add_argument("--features", type=Path, help="NPZ of extracted pose samples")
    parser.add_argument("--model", type=Path, default=ROOT / "model")
    parser.add_argument(
        "--pose-model",
        type=Path,
        default=Path.home() / ".cache/smartcourt/pose_lite_v1.task",
    )
    args = parser.parse_args()
    if args.video:
        from extract import setup, video_features

        setup(ensure_pose(args.pose_model))
        pose, _ = video_features(args.video)
    else:
        with np.load(args.features) as file:
            pose = file["pose"]
    print(json.dumps(predict(pose, args.model), indent=2))
