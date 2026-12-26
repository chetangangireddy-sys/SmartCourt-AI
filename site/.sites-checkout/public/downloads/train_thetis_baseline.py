"""Reproducible, participant-disjoint RGB stroke-recognition baseline.

This is a low-resolution appearance/motion baseline, not a biomechanics model.
No final-test tuning, no phone-video claims, no invented performance numbers.
Run with Python, numpy, opencv-python-headless, OpenCV machine learning.
"""
import argparse
import concurrent.futures
import hashlib
import json
import re
import subprocess
import time
from pathlib import Path

import cv2
import numpy as np

PLAYERS = [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53]
TEST_PLAYERS = {9, 25, 41, 53}


def features(path):
    cap = cv2.VideoCapture(str(path))
    count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    frames = []
    try:
        if count < 2:
            raise ValueError('Too few frames')
        for index in np.linspace(0, count - 1, 16).astype(int):
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(index))
            ok, image = cap.read()
            if not ok:
                raise ValueError('Frame decode failed')
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
            small = cv2.resize(gray, (24, 24), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
            frames.append(small)
    finally:
        cap.release()
    sequence = np.stack(frames)
    motion = np.abs(np.diff(sequence, axis=0))
    # Temporal sequence plus motion summaries. No test-set normalization is fitted.
    return np.concatenate([sequence.ravel(), motion.mean(axis=0).ravel(), motion.max(axis=0).ravel()])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--tree', required=True, help='GitHub recursive tree JSON')
    parser.add_argument('--cache', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    cache, output = Path(args.cache), Path(args.output)
    cache.mkdir(parents=True, exist_ok=True)
    output.mkdir(parents=True, exist_ok=True)
    tree = json.loads(Path(args.tree).read_text())
    entries = []
    for item in tree['tree']:
        path = item['path']
        match = re.search(r'/p(\d+)_.*_s1\.avi$', path)
        if path.startswith('VIDEO_RGB/') and match and int(match[1]) in PLAYERS:
            entries.append({'path': path, 'participant': int(match[1]), 'label': path.split('/')[1], 'git_blob_sha': item['sha']})
    entries.sort(key=lambda x: x['path'])
    if len(entries) != 12 * len(PLAYERS):
        raise ValueError(f'Expected {12 * len(PLAYERS)} first-repeat RGB clips, found {len(entries)}')

    def download(item):
        dest = cache / Path(item['path']).name
        def valid(path):
            if not path.exists():
                return False
            raw = path.read_bytes()
            actual = hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
            return actual == item['git_blob_sha']
        if not valid(dest):
            temporary = dest.with_suffix('.download')
            subprocess.run(['curl', '-fsSL', '--retry', '2', '--max-time', '90',
                            'https://raw.githubusercontent.com/THETIS-dataset/dataset/main/' + item['path'],
                            '-o', str(temporary)], check=True)
            if not valid(temporary):
                raise ValueError('Git blob integrity mismatch for ' + item['path'])
            temporary.replace(dest)
        return item, dest

    completed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(download, item) for item in entries]
        for f in concurrent.futures.as_completed(futures):
            completed.append(f.result())
            print(f'Downloaded and verified {len(completed)}/{len(entries)} clips', flush=True)
    completed.sort(key=lambda x: x[0]['path'])
    rows, failures = [], []
    for i, (item, path) in enumerate(completed):
        try:
            rows.append((item, features(path)))
        except Exception as error:
            failures.append({'path': item['path'], 'error': str(error)})
        if (i + 1) % 12 == 0:
            print(f'Extracted {i + 1}/{len(completed)} clips', flush=True)
    X = np.stack([x for _, x in rows])
    y = np.array([item['label'] for item, _ in rows])
    test = np.array([item['participant'] in TEST_PLAYERS for item, _ in rows])
    classes = sorted(set(y))
    cv2.setRNGSeed(2026)
    model = cv2.ml.RTrees_create()
    model.setMaxDepth(18)
    model.setMinSampleCount(2)
    model.setTermCriteria((cv2.TERM_CRITERIA_MAX_ITER, 300, 0))
    encoded = np.array([classes.index(str(label)) for label in y], dtype=np.int32)
    start = time.perf_counter()
    model.train(X[~test].astype(np.float32), cv2.ml.ROW_SAMPLE, encoded[~test])
    training_seconds = time.perf_counter() - start
    start = time.perf_counter()
    _, predicted_codes = model.predict(X[test].astype(np.float32))
    pred = np.array([classes[int(code)] for code in predicted_codes.ravel()])
    classify_ms = 1000 * (time.perf_counter() - start) / max(1, int(test.sum()))
    matrix = np.zeros((len(classes), len(classes)), dtype=int)
    for actual, guess in zip(y[test], pred):
        matrix[classes.index(str(actual)), classes.index(str(guess))] += 1
    report = {}
    for i, label in enumerate(classes):
        tp = int(matrix[i,i]); support = int(matrix[i].sum()); predicted_count=int(matrix[:,i].sum())
        precision = tp / predicted_count if predicted_count else 0
        recall = tp / support if support else 0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0
        report[label]={'precision':precision,'recall':recall,'f1-score':f1,'support':support}
    manifest = [{**item, 'split': 'test' if item['participant'] in TEST_PLAYERS else 'train'} for item, _ in rows]
    result = {
        'method': 'OpenCV random-forest RGB temporal appearance/motion baseline, 16 frames resized to 24x24; no pose input',
        'dataset': 'THETIS RGB, first repetition only', 'repository_commit': tree.get('sha'),
        'train_participants': [x for x in PLAYERS if x not in TEST_PLAYERS],
        'test_participants': sorted(TEST_PLAYERS), 'participant_overlap': [],
        'train_clips': int((~test).sum()), 'test_clips': int(test.sum()), 'classes': classes,
        'accuracy': float(np.mean(y[test] == pred)),
        'macro_f1': float(np.mean([row['f1-score'] for row in report.values()])),
        'classification_report': report,
        'confusion_matrix': matrix.tolist(),
        'failed_clips': failures, 'training_seconds': training_seconds,
        'classifier_only_ms_per_clip': classify_ms,
        'limitations': ['Small selected dataset subset and single held-out split', 'Kinect indoor RGB, not phone footage',
                       'Appearance and background confounds remain', 'No preprocessing or model selection tuned on test results',
                       'Not a 3D biomechanics model; no angle, speed, placement, or tactic validation',
                       'Classifier timing excludes video decoding and feature extraction'],
    }
    (output / 'results.json').write_text(json.dumps(result, indent=2))
    (output / 'manifest.json').write_text(json.dumps(manifest, indent=2))
    (output / 'predictions.json').write_text(json.dumps([
        {'path': item['path'], 'actual': str(actual), 'predicted': str(predicted)}
        for (item, _), actual, predicted in zip([r for r, t in zip(rows, test) if t], y[test], pred)
    ], indent=2))
    model.save(str(output / 'baseline.xml'))
    (output/'labels.json').write_text(json.dumps(classes))
    print(json.dumps({k: result[k] for k in ['train_clips', 'test_clips', 'accuracy', 'macro_f1', 'training_seconds']}), flush=True)


if __name__ == '__main__':
    main()
