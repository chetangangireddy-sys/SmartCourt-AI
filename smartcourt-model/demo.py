"""Try two fixed held-out THETIS examples; download only these two videos."""

from pathlib import Path
from urllib.request import urlopen
from tempfile import TemporaryDirectory
import hashlib
import json

from predict import ROOT, ensure_pose, predict
from extract import setup, video_features
from fetch import ROOT as DATASET_URL

EXAMPLES = ["p2_foreflat_s1.avi", "p2_serkick_s1.avi"]


def main():
    manifest = json.loads((ROOT / "model/manifest.json").read_text())
    entries = {row["filename"]: row for row in manifest}
    weights = ensure_pose(Path.home() / ".cache/smartcourt/pose_lite_v1.task")
    setup(weights)
    with TemporaryDirectory() as tmp:
        for name in EXAMPLES:
            item = entries[name]
            with urlopen(DATASET_URL + item["path"], timeout=90) as response:
                data = response.read()
            blob = b"blob " + str(len(data)).encode() + b"\0" + data
            if hashlib.sha1(blob).hexdigest() != item["sha"]:
                raise ValueError(f"Video checksum mismatch for {name}")
            path = Path(tmp) / name
            path.write_bytes(data)
            pose, _ = video_features(path)
            result = predict(pose, ROOT / "model")
            print(
                json.dumps(
                    {"file": name, "dataset_label": item["label"], **result}, indent=2
                )
            )


if __name__ == "__main__":
    main()
