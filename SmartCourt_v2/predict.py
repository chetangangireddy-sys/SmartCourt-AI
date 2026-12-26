"""Classify one trimmed tennis stroke from a video using the released CNN weights."""

import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import numpy as np
from strokes import classify
from motion import video_motion, summary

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


def predict(pose, motion_descriptor, model):
    weights = {}
    for key, name in [
        ("original", "shot_cnn.npz"),
        ("phase", "phase_cnn.npz"),
        ("hybrid", "hybrid.npz"),
    ]:
        with np.load(model / name) as file:
            weights[key] = dict(file)
    scores, coverage = classify(pose, motion_descriptor, **weights)
    if coverage < 0.5:
        return {"status": "insufficient_pose", "detected_frame_fraction": coverage}
    labels = json.loads((model / "labels.json").read_text())
    rank = np.argsort(-scores)[:3]
    return {
        "status": "ok",
        "detected_frame_fraction": coverage,
        "prediction": labels[rank[0]],
        "top_three": [
            {"stroke": labels[k], "relative_score": round(float(scores[k]), 6)}
            for k in rank
        ],
        "score_note": "Scores rank stroke labels and are not calibrated confidence probabilities.",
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
    parser.add_argument(
        "--motion", type=Path, help="Cached NPY motion maps, required with --features"
    )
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
        motion_descriptor = summary(video_motion(args.video, pose))
    else:
        if args.motion is None:
            parser.error("--motion is required with --features")
        motion_descriptor = summary(np.load(args.motion))
        with np.load(args.features) as file:
            pose = file["pose"]
    print(json.dumps(predict(pose, motion_descriptor, args.model), indent=2))
