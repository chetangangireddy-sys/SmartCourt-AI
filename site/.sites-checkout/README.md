# SmartCourt evidence site

Static website and browser-based pose prototype. Brand assets and fonts come from the existing deck. No real customer responses or model results are fabricated. A real initial RGB baseline scored 18.75% accuracy and 0.156 macro F1 on 48 held-out THETIS clips. This result is below target.

## Pages

- `/` product concept and current scope
- `/prototype/` short-video MediaPipe world-landmark measurement and CSV export
- `/evidence/` evidence status, methods, market calculator, and APA references
- `/research/` anonymous research questionnaire with local response-file download
- `/research/organizer.html` browser-local response aggregation
- `/poster/` printable evidence-summary draft

The questionnaire has no server and sends no responses automatically. Participants must return downloaded files to the researcher. Neither raw videos nor customer answers are uploaded by this code. Model libraries and weights are bundled with the website. An initial page load needs network access.

## Technical status

This is a pretrained pose-estimation integration, not a newly trained SmartCourt model. Estimated 3D elbow angles are derived from world landmarks. Coverage and latency do not establish accuracy. The separate offline RGB random-forest baseline covers 12 dataset shot categories, with low measured performance. No ball tracking, speed, placement, or tactical validation is implemented. See `ml/train_thetis_baseline.py` and `ml/results/`.

## Evidence collection

1. Collect 15–20 real household responses across coaching-access levels. State convenience-sampling limitations. Do not invent quotes or conversion.
2. Obtain permission for videos. Test THETIS and phone footage separately.
3. Save inference CSV, device/browser, clip origin, failures, and independent references.
4. Verify reachable player counts with dated official rosters or coach-confirmed totals.
5. Run a same-task comparison of eligible competing workflows before claiming superiority.
6. Replace unfinished poster sections only after evidence exists.

## THETIS development

Get the dataset from https://github.com/THETIS-dataset/dataset. Preserve participant IDs and labels. Never split one player's clips across development and final test sets. The Kinect corpus does not by itself validate smartphone operation, ball tracking, or tactics. Respect dataset terms and avoid republishing raw footage without permission.

## Delivery readiness

The old November 18 milestone is already past as of this draft. Use actual completion dates. Owning playsmartcourt.com does not automatically connect it to hosting. DNS and public-access configuration must be completed and verified before giving judges that link.


## Player service update

The site now uses the Sites Vinext starter with D1 for account-specific preferences, session measurements, practice checklists, and private feedback. R2 stores an optional original video only after the player opts in. The hosting audience remains private. Authentication is handled by the hosting platform. All session operations check the signed-in user on the server.

The source of static pages and model assets is now `public/`; `dist/` is generated. The old home and pose pages are retained under `public/legacy/`. `/app` is the player workspace; `/prototype` redirects there.

Practice routines are general templates selected by the player's goal and setup. A coverage failure changes recording guidance. The service does not infer technique correctness from an elbow angle. No paid subscription or checkout is active. Model validation status and actual baseline scores remain unchanged.

Run `npm run dev` for a local preview, with local D1 migrations applied using the starter workflow. `tests/service.integration.mjs` checks local authentication, CSRF protection, profile persistence, report validation, session CRUD, and checklist persistence. Its synthetic fixtures are never customer research or accuracy evidence.
