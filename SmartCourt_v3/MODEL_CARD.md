# SmartCourt v3 · Pure-Pose Browser Ensemble

The v3 pure-pose browser-native classifier correctly identified **261 / 360 clips (72.5%)**, with macro F1 **0.724**, across 12 THETIS stroke labels — running 100% natively in TypeScript in the browser with **zero Pyodide** and **zero optical flow**.

| Metric | v1 Original CNN | v2 Browser CNN (Pyodide) | v3 Browser Pure-Pose (TS) | v2 Full Python (Flow) |
| --- | ---: | ---: | ---: | ---: |
| Exact stroke accuracy | 66.4% | 67.5% | **72.5%** | 73.6% |
| Macro F1 | 0.651 | 0.670 | **0.724** | 0.737 |
| Correct predictions | 239 / 360 | 243 / 360 | **261 / 360** | 265 / 360 |
| Validation macro F1 (8 unseen players) | 0.549 | 0.632 | **0.676** | 0.655 |
| Runtime dependency | Python / NPZ | 30MB Pyodide + SciPy CDN | **2.75 MB binary + pure TS** | Python + OpenCV |

## What changed in v3

1. **Canonicalized 3D Biomechanical Descriptor (`183-d`)**: Computes handedness-normalized 3D joint angles (dominant and non-dominant elbow, shoulder abduction, knee flexion), shoulder/hip line vectors, wrist-to-shoulder spacing, two-hand wrist separation, and dominant wrist velocity/speed across 6 phase-normalized swing intervals.
2. **Pure-Pose PCA-Whitened RBF Kernel**: Combines the `1560-d` pose trajectory descriptor (`0.30`) and `183-d` biomechanical descriptor (`0.70`) fitted exclusively on the 37 training players (`gamma=2.0`, `reg=0.30`), blended with the frozen `shot_cnn` (`0.15`) and `phase_cnn` (`0.35`) at weights `[0.15, 0.35, 0.50]`.
3. **Invariant to court background & camera framing**: Because v3 operates purely on hip-centered, torso-normalized 3D/2D landmarks, it does not depend on full-frame pixel differences or optical flow crops that shift with phone zoom or court backgrounds.

## Evaluation scope

- Uses the identical participant-disjoint THETIS split: **37 training players (1,332 clips)**, **8 validation players (288 clips)**, and **10 test players (360 clips)**.
- Hyperparameters were selected strictly on the 8-player validation split and evaluated once on the 10-player test set.
- As in v2, the 10 test players were reused across releases, and phone-video footage still requires independent field validation.
