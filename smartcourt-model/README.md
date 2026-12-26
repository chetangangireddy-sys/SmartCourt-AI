# SmartCourt · THETIS stroke classifier

This package contains a trained temporal convolutional neural network, its evaluation on ten held-out tennis players, and the code to run it on a video. Start with **MODEL_CARD.md** for results by stroke.

## Try the trained weights

Use CPython 3.12 on Linux x86_64 and run from this folder. The first run downloads Google's frozen Pose Landmarker Lite model. Have curl on your PATH. A GPU or a paid account is unnecessary.

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python demo.py
python predict.py --video your_trimmed_stroke.mp4
```

The demo downloads two specific held-out THETIS clips, verifies their checksums, and prints their dataset labels beside the model's predictions. For your own clip, trim it to one stroke, keep a single player in frame, and include the start and end of the motion. The output gives the three highest-scoring stroke labels and the fraction of sampled frames with a detected pose. The softmax scores rank the labels. They have not been calibrated into probabilities of being correct. The CLI withholds a prediction when it finds a pose in fewer than half the sampled frames. It does not detect out-of-distribution strokes or recognize an empty swing as a separate action.

## What was learned

Google's existing model locates body landmarks independently in 24 evenly spaced video frames. SmartCourt's model takes 23 of those landmarks per frame and learns the differences between 12 THETIS stroke labels. It uses estimated 3D joint positions, 2D joint positions, frame-to-frame changes, and landmark visibility. Positions are centered at the hips and scaled using torso length. Temporal convolutions look for movement across adjacent samples. No player IDs or filenames enter either model.

Training used two CNN widths, 48 and 72 channels, for 65 epochs apiece. The selected checkpoint had the best validation macro F1 across both runs. The packaged weights were frozen before scoring the independent test group. Each player belongs to exactly one split. The same-split grayscale-video random forest is a separate comparison model.

## Reproduce training

The archive excludes source videos. Downloading the RGB subset contacts the THETIS authors' public repository. Allow several GB of free disk space in addition to the Python environment. Run from this folder.

```bash
python fetch.py --work work
python -c "from pathlib import Path; from predict import ensure_pose; ensure_pose(Path('work/pose.task'))"
python extract.py --work work --workers 4
python train.py --work work --output reproduced-model --epochs 65
```

Set `OPENBLAS_NUM_THREADS=1` and `OMP_NUM_THREADS=1` if CPU libraries create excessive threads. Reproductions on different hardware or numerical libraries can vary slightly. To use different trained weights, pass `--model reproduced-model` to predict.py.

## Files

| File | What it contains |
| --- | --- |
| model/shot_cnn.npz | Learned CNN weights and training-set normalization statistics |
| model/labels.json | Label order used by the classifier |
| model/results.json | Held-out scores, baseline, detection coverage, and validation selection |
| model/predictions.csv | One row per held-out clip with the human-provided THETIS label and model outputs |
| model/manifest.json | Clip paths, source hashes, player IDs, and split assignments |
| model/validation_history.json | Validation macro F1 for every checkpoint |
| MODEL_CARD.md | Readable results, mistakes, scope, and next test |
| confusion.png | Test-set confusion matrix with counts |

## Sources

- THETIS project and dataset documentation. https://github.com/THETIS-dataset/dataset
- Google. Pose Landmarker. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
- Dataset snapshot. https://github.com/THETIS-dataset/dataset/tree/2c68a9426afb5a9528b8f7c58091fb8a254ccbea

For use in the project, describe this as a **THETIS stroke-classification prototype**. Ball speed, placement, tactical shot choice, continuous rally segmentation, form quality, and phone-video performance need additional data and separate evaluations. External dataset and third-party model terms apply to their respective materials.
