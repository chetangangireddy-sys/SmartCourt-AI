"""Summarize body-centered video motion independently of the stroke labels."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2
import numpy as np


def crop_transform(pose, width, height):
    visible = pose[:, :, 6] > 0.45
    xy = pose[:, :, 3:5] * np.array([width, height])
    good = visible[:, 13] & visible[:, 14]
    if not good.any():
        return np.float32([[96 / width, 0, 0], [0, 96 / height, 0]])
    hips = xy[:, [13, 14]].mean(1)
    shoulders = xy[:, [1, 2]].mean(1)
    upper = good & visible[:, 1] & visible[:, 2]
    torso = (
        np.median(np.linalg.norm(hips[upper] - shoulders[upper], axis=1))
        if upper.any()
        else height * 0.15
    )
    side = np.clip(torso * 6, height * 0.45, height * 1.8)
    cx, cy = np.median(hips[good], axis=0)
    return np.float32(
        [[96 / side, 0, 48 - cx * 96 / side], [0, 96 / side, 57 - cy * 96 / side]]
    )


def video_motion(path, pose):
    capture = cv2.VideoCapture(str(path))
    cv2.setNumThreads(1)
    try:
        n = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
        if n < 2:
            raise ValueError(f"Unreadable clip {path}")
        ids = np.rint(np.linspace(0, n - 1, len(pose))).astype(int)
        transform = crop_transform(
            pose,
            int(capture.get(cv2.CAP_PROP_FRAME_WIDTH)),
            int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT)),
        )
        sequence = []
        for t in ids:
            capture.set(cv2.CAP_PROP_POS_FRAMES, int(t))
            ok, img = capture.read()
            if not ok:
                raise ValueError(f"Unreadable frame {t} in {path}")
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            sequence.append(
                cv2.warpAffine(
                    gray,
                    transform,
                    (96, 96),
                    flags=cv2.INTER_LINEAR,
                    borderMode=cv2.BORDER_REPLICATE,
                )
            )
    finally:
        capture.release()
    gray = np.float32(sequence)
    background = np.median(gray, axis=0)
    delta = np.abs(gray - background)
    steps = np.abs(np.diff(gray, axis=0, prepend=gray[:1]))
    maps = []
    for t in range(len(sequence)):
        flow = cv2.calcOpticalFlowFarneback(
            sequence[max(0, t - 1)], sequence[t], None, 0.5, 2, 13, 2, 5, 1.1, 0
        )
        fx, fy = flow.transpose(2, 0, 1)
        channels = [
            np.maximum(delta[t] - 6, 0),
            np.maximum(steps[t] - 4, 0),
            np.maximum(fx, 0),
            np.maximum(-fx, 0),
            np.maximum(fy, 0),
            np.maximum(-fy, 0),
        ]
        maps.append(
            np.stack(
                [
                    cv2.resize(ch, (10, 10), interpolation=cv2.INTER_AREA)
                    for ch in channels
                ]
            )
        )
    return np.asarray(maps, dtype=np.float16)


def summary(maps):
    a = np.sqrt(np.maximum(maps.astype("f"), 0))
    a /= np.maximum(np.sqrt((a * a).mean(axis=(0, 2, 3), keepdims=True)), 0.08)
    return np.r_[
        np.stack([part.mean(0) for part in np.array_split(a, 6)]).ravel(),
        a.max(0).ravel(),
    ].astype("f")


def cache_one(args):
    work, name = args
    target = work / "motion" / (Path(name).stem + ".npy")
    if target.exists():
        return
    with np.load(work / "features" / (Path(name).stem + ".npz")) as data:
        pose = data["pose"]
    maps = video_motion(work / "rgb" / name, pose)
    temporary = target.with_suffix(".part")
    with temporary.open("wb") as file:
        np.save(file, maps)
    temporary.replace(target)


def main():
    import time

    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, default=Path("work"))
    p.add_argument("--workers", type=int, default=4)
    p.add_argument("--follow", action="store_true")
    a = p.parse_args()
    (a.work / "motion").mkdir(exist_ok=True)
    rows = json.loads((a.work / "manifest.json").read_text())
    with ProcessPoolExecutor(a.workers) as pool:
        while True:
            jobs = [
                (a.work, r["filename"])
                for r in rows
                if (a.work / "features" / (Path(r["filename"]).stem + ".npz")).exists()
                and not (
                    a.work / "motion" / (Path(r["filename"]).stem + ".npy")
                ).exists()
            ]
            for _ in pool.map(cache_one, jobs, chunksize=5):
                pass
            count = len(list((a.work / "motion").glob("*.npy")))
            print(f"Prepared motion {count} / {len(rows)}", flush=True)
            if count == len(rows) or not a.follow:
                break
            time.sleep(3)


if __name__ == "__main__":
    main()
