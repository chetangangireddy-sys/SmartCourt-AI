# SmartCourt v2 · stroke recognition

The frozen v2 classifier correctly identified **265 / 360 clips (73.6%)**, with macro F1 **0.737**, across 12 THETIS stroke labels.

| Metric | Original CNN | Version 2 |
| --- | ---: | ---: |
| Exact stroke accuracy | 66.4% | 73.6% |
| Macro F1 | 0.651 | 0.737 |
| Correct predictions | 239 / 360 | 265 / 360 |

The difference in accuracy was **+7.2 percentage points**. Aggregating predictions into forehand, backhand, serve and smash gave 321 / 360 correct (89.2%). Exact recognition of all 12 labels is the primary result.

## What changed

Version 2 uses the frozen original CNN, a second CNN trained on smoother and time-normalized pose trajectories, and a classifier using body poses and image motion. The final mix was selected by validation macro F1. The selected blend is recorded in model/selection.json, along with every candidate. The video motion branch uses differences between frames and optical flow in a body-centered crop. No racket or ball detector is trained.

## Per-stroke comparison

| Stroke | Original correct / 30 | Version 2 correct / 30 | V2 precision | V2 recall | V2 F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Backhand | 29 | 30 | 0.882 | 1.000 | 0.938 |
| Two-handed backhand | 24 | 26 | 0.839 | 0.867 | 0.852 |
| Backhand slice | 16 | 20 | 0.800 | 0.667 | 0.727 |
| Backhand volley | 20 | 19 | 0.826 | 0.633 | 0.717 |
| Flat serve | 13 | 19 | 0.413 | 0.633 | 0.500 |
| Flat forehand | 26 | 25 | 0.862 | 0.833 | 0.847 |
| Open-stance forehand | 27 | 27 | 0.771 | 0.900 | 0.831 |
| Forehand slice | 21 | 25 | 0.714 | 0.833 | 0.769 |
| Forehand volley | 23 | 22 | 0.815 | 0.733 | 0.772 |
| Kick serve | 18 | 19 | 0.760 | 0.633 | 0.691 |
| Slice serve | 2 | 14 | 0.636 | 0.467 | 0.538 |
| Smash | 20 | 19 | 0.679 | 0.633 | 0.655 |

## Frequent remaining errors

- Slice serve predicted as Flat serve in 11 clips.
- Smash predicted as Flat serve in 9 clips.
- Forehand volley predicted as Forehand slice in 6 clips.
- Kick serve predicted as Flat serve in 6 clips.
- Backhand volley predicted as Backhand slice in 5 clips.

## Evaluation protocol

All 1,980 THETIS RGB clips are assigned by participant. Training has 37 people / 1,332 clips, validation has 8 / 288, and the test benchmark has 10 / 360. Each test stroke has 30 clips. All three repetitions by any player stay in one split. No test player appears in a fitted training component.

The new CNN's checkpoint and the kernel classifier's preprocessing, hyperparameters and blend are chosen using development data. Centering, scaling, PCA, and kernel references are fitted on training data. Model hashes were recorded before v2 test inference. The restored original CNN reproduced its 239 / 360 result on the rebuilt features.

**The ten test players were used in the previous release.** Its errors informed the direction of v2 development. This is a repeated benchmark, and the result needs independent confirmation on newly collected phone footage. No v2 test scores were used to choose a second version of the blend.

The sampled test-player accuracies range from 36.1% to 91.7%. A descriptive 95% player-bootstrap interval is 61.7% to 83.9%. The paired interval for the accuracy difference is -1.1 to +14.2 percentage points. These intervals resample the ten test players, and do not account for development informed by the earlier benchmark.

The quality gate accepts a clip with a detected pose in at least half of sampled frames. It accepted 360 / 360 clips and produced 265 correct labels when abstentions count as unsuccessful outputs. Rank scores are uncalibrated.

## Scope of the claim

These results measure action recognition on controlled recordings already trimmed to one stroke. Phone-video accuracy, ball speed, placement, continuous-rally segmentation, joint-angle accuracy, and coaching benefit each need separate data and evaluation. MediaPipe supplies estimated 3D coordinates. This project has not measured their depth or angle error.

## Next independent test

Freeze this release before collecting new footage. Score permitted phone recordings from players absent from THETIS. Use independent stroke labels and report the full confusion matrix, accuracy, macro F1, and rejected-clip counts by camera view.

## Sources

THETIS dataset and documentation. https://github.com/THETIS-dataset/dataset

Google Pose Landmarker documentation. https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
