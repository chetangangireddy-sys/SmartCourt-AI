# SmartCourt · Held-out stroke recognition results

**239 correct predictions out of 360 clips (66.4%)** across 12 shot types. Macro F1 was **0.651**. The test group comprised ten players who were absent from training and checkpoint selection. Each contributed three recordings of every shot.

| Method | Test accuracy | Macro F1 | Correct / total |
| --- | ---: | ---: | ---: |
| Frozen MediaPipe + trained temporal CNN | 66.4% | 0.651 | 239 / 360 |
| Grayscale video + random forest | 27.2% | 0.263 | 98 / 360 |
| Uniform random guess (expected accuracy) | 8.3% | — | — |

Accuracy counts correct top-ranked stroke labels. Macro F1 assigns equal weight to each stroke and accounts for both missed strokes and false labels. The CNN's accuracy difference versus the same-split random forest was **+39.2 percentage points**. Individual test-player accuracies ranged from 19.4% to 86.1%. A descriptive 95% player-bootstrap interval for mean accuracy is 54.2% to 75.8% (10 players resampled with replacement, 10,000 replicates). This interval describes variability within THETIS.

## Per-stroke results

| Dataset stroke | Correct / 30 | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: |
| Backhand | 29 / 30 | 0.879 | 0.967 | 0.921 |
| Two-handed backhand | 24 / 30 | 0.857 | 0.800 | 0.828 |
| Backhand slice | 16 / 30 | 0.800 | 0.533 | 0.640 |
| Backhand volley | 20 / 30 | 0.800 | 0.667 | 0.727 |
| Flat serve | 13 / 30 | 0.302 | 0.433 | 0.356 |
| Flat forehand | 26 / 30 | 0.839 | 0.867 | 0.852 |
| Open-stance forehand | 27 / 30 | 0.794 | 0.900 | 0.844 |
| Forehand slice | 21 / 30 | 0.750 | 0.700 | 0.724 |
| Forehand volley | 23 / 30 | 0.622 | 0.767 | 0.687 |
| Kick serve | 18 / 30 | 0.409 | 0.600 | 0.486 |
| Slice serve | 2 / 30 | 0.500 | 0.067 | 0.118 |
| Smash | 20 / 30 | 0.606 | 0.667 | 0.635 |

## Broader stroke families

If a player only needs the family (forehand, backhand, serve, or smash), the same 12-label outputs give 310 / 360 correct (86.1%). This secondary calculation counts confusion between serve types as correct. The 12-stroke result above is the primary measure.

- Backhand: 101 / 120.
- Forehand: 112 / 120.
- Serve: 77 / 90.
- Smash: 20 / 30.

## Most frequent errors

Actual stroke → predicted stroke, with counts across the 360 test clips.

- Slice serve → Flat serve: 15 clips.
- Flat serve → Kick serve: 10 clips.
- Slice serve → Kick serve: 10 clips.
- Forehand slice → Forehand volley: 8 clips.
- Smash → Flat serve: 8 clips.

## What was evaluated

- **Input.** The 1,980 RGB clips from THETIS, 55 players, three repetitions per stroke, all 12 labels. Each clip already contains one stroke. No Kinect skeleton tracks, depth images, player identity, or stroke labels were fed into the predictor.
- **Split.** Train: 1,332 clips / 37 players. Validation: 288 / 8. Final test: 360 / 10. The manifest gives every assignment. All previous small-baseline participants were confined to training.
- **Selection.** The best validation macro F1 was 0.549 (width 72, seed 271, epoch 6). The test set took no part in training, normalization or checkpoint selection.
- **Pose extraction.** The pretrained Google model detected a pose in 99.7% of sampled test frames. The CLI accepted 360 / 360 clips with a pose in at least half of the frames. With abstentions counted as unsuccessful outputs, it returned 239 correct labels out of 360 inputs. The headline CNN scores above use the argmax for every clip, including any rejected clips.
- **Baseline.** A separate random forest used low-resolution grayscale images and temporal differences. The clips, split, test labels, and metric definitions were identical.
- **Limits.** These are controlled Kinect RGB recordings. A video from a phone can be submitted to the CLI, but its accuracy on that source has not been measured. Estimated 3D joints are model outputs, not ground-truth depth measurements. This experiment does not measure shot placement, ball speed, technique quality, or coaching effectiveness.
- **Next test.** Freeze these weights. For consenting players outside THETIS, collect phone clips from rear-court and side views. Have a coach label each stroke without seeing the prediction. Report accuracy, macro F1 and withheld-clip counts by camera view.
