"""Download and classify two fixed test examples, including a kick serve."""

from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen
import hashlib
import json
from predict import ROOT, ensure_pose, predict
from extract import setup, video_features
from fetch import ROOT as DATASET_URL
from motion import summary, video_motion


def main():
    manifest = json.loads((ROOT / "model/manifest.json").read_text())
    entries = {row["filename"]: row for row in manifest}
    setup(ensure_pose(Path.home() / ".cache/smartcourt/pose_lite_v1.task"))
    with TemporaryDirectory() as folder:
        for name in ["p2_foreflat_s1.avi", "p2_serkick_s1.avi"]:
            row = entries[name]
            with urlopen(DATASET_URL + row["path"], timeout=90) as response:
                data = response.read()
            blob = b"blob " + str(len(data)).encode() + b"\0" + data
            if hashlib.sha1(blob).hexdigest() != row["sha"]:
                raise ValueError(f"Checksum mismatch for {name}")
            path = Path(folder) / name
            path.write_bytes(data)
            pose, _ = video_features(path)
            result = predict(pose, summary(video_motion(path, pose)), ROOT / "model")
            print(
                json.dumps(
                    {"file": name, "dataset_label": row["label"], **result}, indent=2
                )
            )


if __name__ == "__main__":
    main()
