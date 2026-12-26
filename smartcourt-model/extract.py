"""Extract pose trajectories; run independently on each frame using frozen Google weights."""

import argparse, json, time
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor, as_completed
import numpy as np
import cv2

FRAMES = 24
JOINTS = [
    0,
    11,
    12,
    13,
    14,
    15,
    16,
    17,
    18,
    19,
    20,
    21,
    22,
    23,
    24,
    25,
    26,
    27,
    28,
    29,
    30,
    31,
    32,
]
detector = None


def setup(weights):
    global detector
    import mediapipe as mp

    cv2.setNumThreads(1)
    detector = mp.tasks.vision.PoseLandmarker.create_from_options(
        mp.tasks.vision.PoseLandmarkerOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(weights)),
            running_mode=mp.tasks.vision.RunningMode.IMAGE,
            num_poses=1,
            output_segmentation_masks=False,
        )
    )


def video_features(path):
    import mediapipe as mp

    video = cv2.VideoCapture(str(path))
    n = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
    if n < 2:
        raise ValueError(f"Unreadable video: {path}")
    ids = np.rint(np.linspace(0, n - 1, FRAMES)).astype(int)
    xs = []
    pixels = []
    try:
        for idx in ids:
            video.set(cv2.CAP_PROP_POS_FRAMES, int(idx))
            ok, bgr = video.read()
            if not ok:
                raise ValueError(f"Frame {idx} could not be read: {path}")
            tiny = cv2.resize(
                cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY),
                (24, 24),
                interpolation=cv2.INTER_AREA,
            )
            pixels.append(tiny)
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            result = detector.detect(
                mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            )
            frame = np.zeros((len(JOINTS), 7), dtype=np.float32)
            if result.pose_landmarks and result.pose_world_landmarks:
                pts = result.pose_landmarks[0]
                world = result.pose_world_landmarks[0]
                for j, i in enumerate(JOINTS):
                    p, w = pts[i], world[i]
                    frame[j] = [w.x, w.y, w.z, p.x, p.y, p.z, p.visibility]
            xs.append(frame)
    finally:
        video.release()
    return np.stack(xs), np.stack(pixels)


def write_one(args):
    source, dest = args
    pose, pixels = video_features(source)
    temporary = dest.with_suffix(".part")
    with temporary.open("wb") as f:
        np.savez_compressed(f, pose=pose, pixels=pixels)
    temporary.replace(dest)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--work", type=Path, default=Path("work"))
    p.add_argument("--workers", type=int, default=5)
    p.add_argument("--follow", action="store_true")
    args = p.parse_args()
    w = args.work
    dest = w / "features"
    dest.mkdir(exist_ok=True)
    manifest = json.loads((w / "manifest.json").read_text())
    with ProcessPoolExecutor(
        max_workers=args.workers, initializer=setup, initargs=(w / "pose.task",)
    ) as pool:
        while True:
            jobs = []
            for f in manifest:
                source = w / "rgb" / f["filename"]
                target = dest / (source.stem + ".npz")
                if source.exists() and not target.exists():
                    jobs.append((source, target))
            for future in as_completed([pool.submit(write_one, job) for job in jobs]):
                future.result()
            done = len(list(dest.glob("*.npz")))
            print("Extracted", done, "/", len(manifest), flush=True)
            if (
                done == len(manifest)
                or not args.follow
                or (w / "fetched.done").exists()
            ):
                break
            time.sleep(2)


if __name__ == "__main__":
    main()
