# SmartCourt AI

**AI Assisted Tennis Coach** — *A training plan from your own tennis playstyle.*

SmartCourt AI turns tennis practice footage into stroke recognition, pose-based movement analysis, court-mapped shot review, and constraint-aware drills tailored to a player's available time and practice setup (solo, partner, or group).

---

## Core Workflow

1. **Upload & Athlete Selection** — Select a practice clip and lock onto the target player with **Follow-Player ROI**.
2. **On-Device Pose & Stroke Classification** — Run **MediaPipe PoseLandmarker** (`23` 3D body landmarks) and the **SmartCourt v3** pure-pose TypeScript classifier directly in the browser, with explicit quality gating for low-visibility frames.
3. **Shot Timeline & Court Review** — Inspect recognized strokes on a synchronized timeline, scrub slow-motion replays, calibrate the court, and mark landing points on the court map.
4. **Practice Drill & Retest** — Turn a specific point into a focused drill matched to time and partner constraints, then retest under comparable camera conditions. Players can override any misclassified stroke in one tap before generating a drill.

---

## Stroke Recognition Benchmarks (THETIS)

Evaluated on the participant-disjoint **THETIS** benchmark across **12 stroke classes** (`1,980` clips across `55` players: `37` train / `8` validation / `10` held-out test):

| Model | Exact Stroke Accuracy | Macro F1 | Correct / 360 | Runtime |
| --- | ---: | ---: | ---: | --- |
| **v1 Original CNN** | 66.4% | 0.651 | 239 / 360 | Python / NPZ |
| **v2 Browser CNN (Pyodide)** | 67.5% | 0.670 | 243 / 360 | Pyodide + SciPy CDN |
| **v3 Browser Pure-Pose (TS)** | **72.5%** | **0.724** | **261 / 360** | **2.75 MB binary + pure TypeScript** |
| **v2 Full Python (Flow + Pose)** | **73.6%** | **0.737** | **265 / 360** | Python + OpenCV |

*Note: The 10-player test set was reused across model iterations, and outdoor phone-video accuracy remains a separate field evaluation.*

---

## Repository Structure

| Directory / File | Contents |
| --- | --- |
| `site/.sites-checkout/` | Next.js + Cloudflare Workers web application, browser pose/classifier pipeline, court map, shot timeline, and automated tests |
| `SmartCourt_v3/` | Pure-pose `v3` TypeScript-ready ensemble training script, `2.75 MB` binary weights, predictions, and [`MODEL_CARD.md`](SmartCourt_v3/MODEL_CARD.md) |
| `SmartCourt_v2/` | Full Python (`Pose + Optical Flow`) classifier, evaluation scripts, confusion matrix, and [`MODEL_CARD.md`](SmartCourt_v2/MODEL_CARD.md) |
| `smartcourt-model/` | Baseline `v1` CNN model, feature extraction, and training pipeline |
| `deliverables/` | Product poster (`24×36"` PDF & PNG), 90-second silent pitch video, 3-minute demo video, and interactive tablet demo |
| `event/` | Pitch deck PDF and supporting competition documents |
| `presentation-theme/` & `work/` | Poster/deck generation scripts, typography assets, and build utilities |

---

## Local Web App Setup

```bash
cd site/.sites-checkout
npm install
npm run dev
```

To run the test suite:

```bash
cd site/.sites-checkout
npm test
```
