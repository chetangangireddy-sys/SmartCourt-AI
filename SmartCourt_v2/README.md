# SmartCourt v2

SmartCourt takes a video trimmed to one tennis stroke and ranks the 12 stroke types in the THETIS dataset. Read MODEL_CARD.md for the actual test results, failure cases, and comparison with v1.

## Run the trained model

The tested environment uses CPython 3.12 on Linux x86_64 with CPU inference.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python demo.py
python predict.py --video your_stroke.mp4
```

The demo downloads two predefined THETIS test clips and checks their source hashes. The first inference downloads Google's existing Pose Landmarker Lite weights. Install curl if your system does not already have it.

Use a clip showing one visible player performing one stroke. Keep the preparation, contact motion, and finish in the clip. The model samples 24 frames, extracts a pose and video motion around the player, and ranks stroke labels. Fewer than half the frames with a detected pose produces an insufficient_pose response. The reported relative scores have not been calibrated as confidence probabilities. The classifier has no separate class for walking, waiting, or an unknown action.

## What changed

- A second temporal CNN processes smoothed pose trajectories and movement timing.
- The pose representation reflects a leftward dominant swing into a common coordinate system using wrist movement as a heuristic. It also retains the unreflected pose in its summary descriptor.
- Body-centered video motion adds information about the image between landmark locations. Optical flow records movement direction, while frame differences summarize changing pixels.
- A kernel classifier combines pose and motion descriptors. PCA and every scaling statistic use training clips.
- The blend of the original CNN, the new CNN, and the kernel classifier is selected using the eight validation players.

The frozen Google pose model provides estimated 3D landmarks. SmartCourt's trainable components learn stroke labels. Their predictions concern action recognition.

## Reproduce the model

Run these commands from the extracted folder. Source videos require several GB of free disk space.

```bash
python fetch.py --work work
python -c "from pathlib import Path; from predict import ensure_pose; ensure_pose(Path('work/pose.task'))"
python extract.py --work work --workers 4
python motion.py --work work --workers 4
python fit_phase.py --work work --model model
python fit_hybrid.py --work work --model model
python evaluate.py --work work --model model
```

If you download the optional training cache, extract it into this folder. It supplies work/manifest.json, work/features and work/motion, so you can start directly with fit_phase.py and skip the video download and extraction steps. The cache contains derived pose and motion arrays.

The original trained CNN weights are supplied so the comparison is reproducible. train.py contains their training routine from v1. fit_phase.py fits two CNN candidates and records every validation epoch. fit_hybrid.py fits its preprocessing on 37 training players and evaluates the specified blend choices on eight validation players. evaluate.py uses the remaining ten players after selection. Numerical libraries or hardware can produce small differences between reproductions.

Keep original v1 weights and the selected v2 model when making comparisons. Editing a model and repeatedly choosing it from the same test score makes that test less independent. This release documents that the earlier v1 test errors informed v2 development. A new phone-video dataset is the next independent test.

## Evidence files

- model/results.json gives metrics, participant splits, and frozen-model hashes.
- model/predictions.csv lists the actual label, v2 prediction, and original prediction for every test clip.
- model/selection.json records all blend candidates and their validation scores.
- model/phase_selection.json records training histories for the new CNN candidates.
- model/manifest.json identifies every video, its source checksum, player ID, and split.
- SmartCourt_v2_Results.pdf presents the comparison in a printable page.
- confusion.png shows all 12 stroke labels and the remaining mistakes.

## Scope

This experiment uses controlled THETIS RGB recordings, each already trimmed to one stroke. Phone-video accuracy, automatic rally segmentation, ball speed, shot placement, and the quality of coaching advice need their own evaluations. Estimated 3D joint positions have no measured angle-error result in this experiment. Optical flow describes image movement and has no physical speed calibration.

## Sources

THETIS dataset and documentation. https://github.com/THETIS-dataset/dataset

Google Pose Landmarker. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker

Pinned dataset revision. https://github.com/THETIS-dataset/dataset/tree/2c68a9426afb5a9528b8f7c58091fb8a254ccbea

Dataset and third-party model terms apply to their respective materials. Source videos are downloaded from their authors and are excluded from this archive.
