# SmartCourt | Antigravity handoff

Open the extracted SmartCourt-DECA folder as your workspace. This is a portable copy of the DECA project at published website commit c388caeece5a7b058aa9835134ba2e31ec7fda89. The copy has no Git remote, session credentials or production customer records. Editing it changes local files. Live deployment is a separate step.

## First session

Paste this into Antigravity:

> Continue my existing SmartCourt DECA app from this workspace. Read START_HERE.md, the submitted pitch deck in event/, and SmartCourt_v2/MODEL_CARD.md. Start the existing site locally, run its pose tests and verify all three Courtside clips against the saved expected predictions. Show me the local URL and a brief feature-status table with working, experimental and planned features. Then improve the player journey from uploading a single-stroke clip to reviewing the predicted stroke and choosing a solo, partner or group drill. Keep the working judge demo, original styling and submitted PDF intact. Use real, reproducible measurements. Work locally and show me the changes before publishing.

## Run it

* Fastest: open deliverables/SmartCourt_Tablet_Demo.html in Chrome. Embedded clips and trained weights work offline. For local HTTP, run python3 -m http.server 8000 --bind 127.0.0.1 --directory site/.sites-checkout/public from this folder, then visit http://127.0.0.1:8000/courtside/index.html. This serves the static demo only.
* Full source: site/.sites-checkout/ (a dot-prefixed folder). From the project root run the commands below. Use the localhost URL printed in the terminal. The portable profile uses local bindings and mock development auth. Production auth, D1 storage, R2 storage and deployment authority stay with the existing host.
* Python model: follow SmartCourt_v2/README.md. Its documented tested environment is Python 3.12 on Linux x86_64. macOS dependency compatibility needs checking. The saved weights are ready for inference.
* Re-training: the companion SmartCourt_v2_Training_Cache.zip has the derived pose and motion arrays. For the full Python model extract it inside SmartCourt_v2/ and follow its README. For work/fastcourt.py extract it at the project root instead. Raw training videos can be retrieved with the supplied fetch script. No full raw-video mirror is included.

```sh
cd site/.sites-checkout
npm ci
node --test tests/pose.test.mjs
npm run dev
```

Use Node compatible with the pinned dependencies (the project declares >=22.13). For a production build check use npm run build. Static demo playback is independent of npm.

## What to open

| Location | Contents |
|---|---|
| site/.sites-checkout/app | Marketing site, player workspace, pricing and server routes |
| site/.sites-checkout/public/courtside | Compact classifier, weights, three example recordings, stored poses and deployment-ready demo |
| site/.sites-checkout/public/model-v2 | Experimental browser phone-video pipeline and research model assets |
| site/.sites-checkout/public/evidence, research, presentation | Benchmark details, anonymous downloadable response form, and judge walkthrough |
| SmartCourt_v2 | Full Python model, trained parameters, split manifest, evaluation, predictions and confusion matrix |
| smartcourt-model | Earlier CNN baseline for comparison |
| event | Submitted 20-slide deck, EIP guidelines and penalty checklist |
| deliverables, presentation-theme | Current portrait poster, offline demo and replay, results, presentation script and earlier walkthrough materials |
| work | Rebuild scripts and fonts for the compact model, demo and poster. Some generation scripts expect downloaded video files under work/rgb. |

## Product brief

SmartCourt is an AI Assisted Tennis Coach for juniors ages 12–18 who train independently and may never have had a private lesson. The proposed buyer is a parent. Adult recreational players and teams are secondary segments. Tagline: “A training plan from your own tennis playstyle.” Match the submitted deck: Anton headings, Inter body in the website, forest #1B6B43, ink #0E1712, cream #F8F7F2, lime #C8E667. Keep the app broader than forehands.

The player should review a shot from a video, understand the limits of the measurement and leave with an activity suited to available partners. Long-term scope includes point breakdowns, estimated 3D mechanics, speed, bounce placement, shot selection and playstyle trends. Start with the code that runs today.

## Evidence and business assumptions

* THETIS has 1,980 clips, 55 players and 12 labels. Train/validation/test splits contain 37/8/10 players. The 360-clip test cohort was reused across iterations. Frozen MediaPipe supplies estimated landmarks. SmartCourt trains the stroke classifiers.
* Original CNN: 239/360 correct, macro F1 0.651. Full pose-and-motion ensemble: 265/360, 73.6%, macro F1 0.737. Compact Courtside classifier: 243/360, 67.5%, macro F1 0.673. The separate browser two-CNN path also got 243/360, macro F1 0.670.
* Courtside runs inference in JavaScript on stored landmarks. It has two correct examples and a two-handed backhand misclassified as an open-stance forehand. The practice activity follows a rule using the reviewed dataset label. The separate upload lab extracts new poses on compatible devices. Tablet camera-video accuracy still needs independent evaluation.
* Pending claims include reliable phone-video performance, angle error, ball speed, bounce position, tactical grading and advantage over a competitor. YOLOv8 was proposed in the deck. There is no verified native iOS release.
* Proposed $19.99 monthly individual plan, $699 four-month team season. Deck assumptions: $5.70 direct cost per individual, $14.29 contribution, $25 monthly fixed, $174 startup. Pricing page accepts a configured Stripe sandbox Payment Link. Live billing and paid entitlements require merchant setup and implementation.
* 12 teams × 20 assumed eligible players = 240, and 20% conversion = 48 hypothetical subscriptions. About 350 reachable contacts is an estimate. No verified conversion, payments, coach-confirmed rosters or customer endorsements were supplied. Record real pilot results with consent and denominators.
* DECA feedback priorities: show a real output and failure, verify roster size, interview actual junior players and payers, test willingness to pay, compare time to a useful drill on equivalent tasks, and rehearse the tablet workflow. The judge evaluates the live presentation. Earlier grading estimates are advisory.
* Presentation: 24 × 36 inch portrait poster and tablet/hotspot, plus an offline HTML demo and 27-second MP4 backup. Allow time for setup and Q&A within 15 minutes.
* Live domain: https://playsmartcourt.com. Existing public demo: https://playsmartcourt.com/courtside/index.html. No hosting changes are needed to start local development.
