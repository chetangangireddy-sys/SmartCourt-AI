"""Download all RGB repetitions for each player and stroke; audit every Git blob."""

import argparse, hashlib, json, re, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import subprocess

PIN = "2c68a9426afb5a9528b8f7c58091fb8a254ccbea"
ROOT = f"https://raw.githubusercontent.com/THETIS-dataset/dataset/{PIN}/"
TREE = (
    "https://api.github.com/repos/THETIS-dataset/dataset/git/trees/"
    + PIN
    + "?recursive=1"
)
TEST = {2, 8, 14, 20, 26, 32, 38, 44, 50, 54}
VALID = {4, 12, 18, 28, 34, 40, 46, 52}


def split(player):
    return "test" if player in TEST else "validation" if player in VALID else "train"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", type=Path, default=Path("work"))
    ap.add_argument(
        "--skip-first",
        action="store_true",
        help="Resume after first repetitions are already being downloaded",
    )
    args = ap.parse_args()
    w = args.work
    (w / "rgb").mkdir(parents=True, exist_ok=True)
    if not (w / "tree.json").exists():
        subprocess.run(
            ["curl", "-fsSL", "--max-time", "90", TREE, "-o", str(w / "tree.json")],
            check=True,
        )
    tree = json.loads((w / "tree.json").read_text())
    if tree["sha"] != PIN:
        raise ValueError("Dataset revision differs from this experiment")
    files = []
    for row in tree["tree"]:
        path = row["path"]
        m = re.search(r"/p(\d+)_\w+_s([123])\.avi$", path)
        if path.startswith("VIDEO_RGB/") and m:
            player = int(m[1])
            files.append(
                dict(
                    path=path,
                    filename=Path(path).name,
                    sha=row["sha"],
                    player=player,
                    label=path.split("/")[1],
                    split=split(player),
                )
            )
    (w / "manifest.json").write_text(json.dumps(files, indent=2))
    if args.skip_first:
        files = [f for f in files if not f["filename"].endswith("_s1.avi")]

    def get(f):
        target = w / "rgb" / f["filename"]
        if target.exists():
            data = target.read_bytes()
        else:
            data = b""
        for attempt in range(3):
            if (
                hashlib.sha1(
                    b"blob " + str(len(data)).encode() + b"\0" + data
                ).hexdigest()
                == f["sha"]
            ):
                if not target.exists() or target.read_bytes() != data:
                    tmp = target.with_suffix(".part")
                    tmp.write_bytes(data)
                    tmp.replace(target)
                return True
            try:
                data = subprocess.check_output(
                    ["curl", "-fsSL", "--max-time", "45", ROOT + f["path"]],
                    stderr=subprocess.DEVNULL,
                )
            except subprocess.CalledProcessError:
                time.sleep(0.5)
        if (
            hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()
            != f["sha"]
        ):
            return False
        tmp = target.with_suffix(".part")
        tmp.write_bytes(data)
        tmp.replace(target)
        return True

    # Interleave users/classes for usable sampling if a remote host fails.
    import random

    random.Random(73).shuffle(files)
    with ThreadPoolExecutor(max_workers=14) as pool:
        fs = {pool.submit(get, f): f for f in files}
        ok = 0
        missing = []
        for i, future in enumerate(as_completed(fs), 1):
            if future.result():
                ok += 1
            else:
                missing.append(fs[future]["filename"])
            if i % 50 == 0 or i == len(fs):
                print(f"Verified {ok}/{i} finished, {len(fs)} planned", flush=True)
    if missing:
        raise RuntimeError(f"Could not verify {len(missing)} clips: {missing}")


if __name__ == "__main__":
    main()
