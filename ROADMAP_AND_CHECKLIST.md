# SmartCourt Product Roadmap & Release Checklist

Last updated: 2026-12-08 (local/staging build; live `playsmartcourt.com` stays preserved until owner approves cutover)

## Milestone Status

| Milestone | Scope | Status |
|---|---|---|
| **M1 · First Product Someone Could Use Twice** | Mobile-first filming guide, phone library upload + manual trim, slow-motion (`0.25×/0.5×/1×`) & `-1f/+1f` video workstation, pose overlay toggle, multi-shot timeline & filters (`auto`/`manual`), rally grouping, forehand multi-rep cues + 10/15/25m drills, camera reference frame, synchronized retest comparison | **Verified in Local Staging (`http://127.0.0.1:5173`)** |
| **M2 · Vision & Biomechanics Pipeline** | Trim & actual timestamps, Follow-Player ROI selection, MediaPipe pose + quality/framing gates, multi-shot wrist-speed segmentation & rally boundary editing, manual 4-corner court homography + bounce map, Ultralytics licensing audit | **Stage 1 + Stage 2 Calibration Shipped; Commercial Ball Detector Planned** |
| **M3 · Coaching Engine** | Coach-reviewed rule/drill library, structured JSON schema (`stroke, phase_windows, observations, evidence_timestamps, quality_flags, suggested_cue, drill, retest_metric, model_version`), plain-language templates (no LLM hallucination) | **Implemented in M1 Build** |
| **M4 · Accounts, Checkout & Paid Access** | D1 accounts (PBKDF2 auth, junior/parent payer fields), 3 free accepted-clip trial quota (0 charged on failed tracking), Stripe Checkout + Portal + raw-body HMAC webhook + idempotent billing table (sandbox ready, live charging disabled) | **Sandbox Ready (Awaiting Guardian Stripe Keys)** |
| **M5 · Credible Public Evidence** | Transparent THETIS benchmarks (v3 pure-pose 261/360 = 72.5%, v2 full 265/360 = 73.6%, Courtside 243/360 = 67.5%), zero fabricated reviews/testimonials, pilot tracking fields | **Active Policy** |
| **M6 · Staged Release Checks** | Local + preview verification before touching `playsmartcourt.com` production or offline DECA tablet demo | **Active** |

---

## Feature Checklist

### Working Features (Verified)
- **Live & Offline DECA Judge Demo (`/courtside/index.html`, `deliverables/SmartCourt_Tablet_Demo.html`):** Works offline with 3 bundled THETIS clips (`flat`, `kick`, `review` challenge clip) and Solo/Partner/Group drill switching without sign-in.
- **SmartCourt v3 Pure-Pose Browser Classifier (`SmartCourt_v3/` + `lib/stroke-classifier.ts`):** 261/360 (72.5%, macro F1 0.724) on 10-player held-out THETIS benchmark; runs in pure TypeScript (<10 ms) with zero Pyodide CDN download.
- **Public Guest & Signed-In D1 Persistence (`app/api/service/[...path]/route.ts`):** Cloudflare D1 (`smartcourt-db`) stores profiles, sessions, checklists, retests, and drill helpfulness feedback.
- **Manual Trim, Timestamped Phase Windows & Replay Scrubbing:** Trims longer phone clips to a single-swing window before running MediaPipe; lets players click timestamps (`Prep`, `Contact Window`, `Finish`) or manually adjust contact time.
- **Forehand-First Mechanics + 12-Stroke Coaching Rules (`lib/tennis-coaching.ts`):** Produces structured observation, cue hypothesis, Solo/Partner/Group drill, and retest metric; withholds conclusions when pose coverage < 50% without charging a trial credit.
- **Retest Side-by-Side Comparison & Drill Outcome Feedback:** Links a retest clip to a prior session, checks camera/stroke comparability before comparing metrics, and records `"Did this drill help?"` + optional note (with `Save Note` & `onBlur` persistence).
- **Accounts, Age-Band Validation, Quota & Account Deletion:** PBKDF2-SHA256 email/password auth in D1 (`sc_auth_token` HTTP-only session cookie), rejects `under_13` independent signups, enforces parent email + consent for `13_to_17_guardian`, enforces 3 free accepted clips (`402` on 4th accepted non-sample clip, `0` charged when pose coverage < 50%), isolates data across accounts, and deletes user sessions/profiles/credits on `DELETE /api/service/auth/account`.
- **Stripe Sandbox & Signature Verification:** `/api/billing/status`, `/checkout`, `/portal`, and raw-body HMAC-SHA256 `/webhook` with idempotency ledger (`billing_events`) and `LIVE_CHECKOUT_ENABLED === 'true'` guard.

### Staging Verification Results
- `npx tsc --noEmit && npm run build`: exit 0
- `node --test tests/pose.test.mjs`: 1/1 pass
- `node --experimental-strip-types --test tests/v3-classifier.test.mjs`: 1/1 pass (<1e-3 parity with Python)
- `node --experimental-strip-types --test tests/milestone1-and-4.test.mjs`: 3/3 pass (age rules, migration, quota, isolation, retest, homography, rally grouping, multi-rep forehand rules, 25m drill adaptation, Stripe HMAC webhook verification, delete)
- `python3 check_site.py`: pass (assets and published THETIS metrics match)
- Browser QA on `http://127.0.0.1:5173`: verified across desktop (`1280x800`), tablet (`768x1024`), and mobile (`390x844`) viewports with zero horizontal overflow — Home interactive sample report, `/plans`, `/courtside/index.html`, and `/app` full video workstation (`0.25×/0.5×/1×`, `-1f/+1f`, skeleton overlay toggle, Follow-Player ROI, `thetis-demo.mp4` 46/50 = 92% visibility & 3 auto shots + manual `+ Mark Shot`, Solo/Partner/Group + 10/15/25m drills, Camera Reference Frame, 4-corner court calibration + bounce map, and synchronized Retest comparison).

### Experimental / Unvalidated Claims (Disclosed Clearly)
- **Phone-video field accuracy:** THETIS benchmarks (72.5% v3 / 73.6% v2) measure trimmed indoor Kinect RGB recordings, not outdoor smartphone video across varied angles/lighting.
- **Swing-phase windows (`phase_windows`):** Currently derived from smoothed wrist-speed peaks + manual contact override; not yet validated against human-annotated phone phase boundaries.
- **3D joint angles:** Derived from MediaPipe world landmarks; independent motion-capture degree error (`<= 8°` target) has not been measured yet.

### Launch Blockers Before Charging Real Money
1. **Guardian-owned Stripe Live Account & Keys:** Founder is under 18; a legal guardian must own the Stripe merchant account, set live `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `STRIPE_PRICE_ID`, and approve enabling live sales.
2. **Phone-Video Validation Cohort:** Collect consented outdoor phone clips across players/views to measure real acceptance rate, accuracy, and phase timing error.
3. **Ball & Racket Detector (Apache-2.0):** Do **not** ship Ultralytics YOLOv8 (AGPL-3.0) in a closed-source SaaS without an Enterprise license. Evaluate **RF-DETR (Nano/Small/Medium/Large, Apache-2.0)**, native **RT-DETRv2 (Apache-2.0)**, or **YOLOX (Apache-2.0)** on labeled tennis phone footage.
4. **Cloudflare R2 Storage (Optional):** Enable R2 in Cloudflare Dashboard if cloud storage of raw user videos is required in production (current workflow keeps videos private in-browser by default).
5. **Minor / Junior Privacy & Consent Policy Review:** Finalize published Terms, Privacy Policy, COPPA/junior-guardian consent workflow, and support contact before paid public launch.
