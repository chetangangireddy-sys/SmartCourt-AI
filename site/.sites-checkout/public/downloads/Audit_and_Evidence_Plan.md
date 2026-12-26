# SmartCourt presentation audit

Reviewed the submitted 20-page deck against the supplied DECA Guide 2026-27, pages 74-77. This is an advisory estimate, not a judge score.

## Scoring interpretation

The supplied guidelines provide one 100-point presentation evaluation form. They do not establish a separately scored written submission. The judge may refer to the submitted deck. A video submission is not required by these pages. Missing video does not impose an automatic developing-band cap. Live delivery and overall impression require observation.

| Criterion | Advisory deck-only estimate | Reason and presentation response |
| --- | ---: | --- |
| Overview | 12/15 | Clear audience, affordability and workflow. Show one actual input and its report. |
| Business opportunity | 10/15 | Published prices support a cost barrier. The Djokovic story does not measure local unmet demand. Use your own tennis experience as founder context, with real research when available. |
| Customer segments | 10/15 | Payer and distribution roles are clear. 20 players per team, eligibility, conversion and retention lack verification. |
| Unique value proposition | 11/15 | Useful workflow positioning and candid competitor table. Demonstrate the actual workflow and avoid claiming superior accuracy without a matched test. |
| Solution | 10/15 | Coherent proposed architecture and financial scenarios. Submitted deck has no measured product validation. Present the new classifier evidence and clearly identify the remaining feature work. |
| Organization | 4/5 | Sections and sequence are clear. |
| Persuasion | 3/5 | The business case depends on several assumptions. Pair each major claim with evidence and close with a specific pilot decision. |
| Delivery | Unscored /5 | Requires the live presentation. |
| Presentation design | 4/5 | Consistent branded deck, with dense references and technical material. Physical setup and poster readability remain to be checked. |
| Overall impression | Unscored /5 | Requires observing poise, professionalism and Q&A. |

Content estimate is 53/75. Assessable content and technique total 64/90. These are judgments based on the deck, not an official grade or a predicted 100-point total. A perfect score or ICDC qualification cannot be guaranteed.

## Rules and penalty review

The deck has 20 slides including the appendix. Slide 2 includes the event title, participant, school, full address and date. Slide 3 is the contents. The body begins on slide 4 and follows sections I-VIII, with bibliography before appendix. Numbering is sequential through slide 20. No structural violation was identified from these checks.

The supplied document references a separate Penalty Point Checklist on page 60. That page was not included, so the full penalty review is incomplete. Signed Statement of Assurances and Academic Integrity must be submitted separately and cannot be verified from the deck. Confirm local event instructions with your advisor.

15 minutes includes setup and judge questions. Target approximately 10 minutes speaking, 1 minute setup and transitions, and 4 minutes for questions. The guidelines supply no power or internet. A charged tablet and personal hotspot are a practical choice, with downloaded evidence and printed visuals for connection failure. Bring only materials you can carry and set up yourself. A paper evidence handout can be left with the judge.

## Every substantive claim needing evidence

| Deck pages | Claim or assumption | Current evidence | What would confirm it | Presentation treatment |
| --- | --- | --- | --- | --- |
| 4, 6, 9, 17 | Players get better independent practice and useful coaching | Product thesis | Observed tasks and repeat use, followed by measured learning outcomes | Demonstrate the workflow and describe benefit as a proposition until tested |
| 5 | Juniors facing budget barriers resemble the story used for inspiration | Founder motivation and celebrity history | Consenting local player or parent account | Brief founder context, then direct product evidence |
| 6, 8 | Never-coached juniors need this product and parents will pay | Targeting hypothesis and published local pricing | Real interviews and price-choice responses, then actual purchase behavior | Identify the payer and explain the validation process |
| 7 | 12 programs x 20 eligible players = 240-player SAM | Planning arithmetic | Dated public rosters or direct confirmation, deduplicated eligibility counts | Keep the 240-player figure labeled as a scenario |
| 7 | 20% conversion, 48 subscribers, 12 paid months | Planning assumptions | Defined trial cohort and eligible offer denominator, actual conversions and renewals | Show sensitivity, not confirmed demand |
| 7 | $57,571.20 potential and $11,514.24 annualized sales | Correct conditional arithmetic | Verified customers and paid duration | Scenario calculator |
| 7 | 2.6M Texas participants = TAM | Broad participation context in deck | Age, geography, platform access and need filters | Do not equate all Texas players with addressable paying juniors |
| 8 | Median income proves payment ability | Population context | Segment-specific budget and price acceptance research | Census context alone does not validate willingness to pay |
| 8, 9 | Family recap, roster view, playstyle profile and progress timeline | Product requirements | Working interfaces with actual saved sessions | Show implemented controls and distinguish manual inputs from model outputs |
| 10 | Proposed point-level workflow outperforms alternatives | Feature-positioning argument | Same-video eligible comparison or same-task completion study | Claim integrated intended workflow, with no comparative accuracy claim |
| 11 | 12 points, 61 mph, 3/8 returns and illustrated court map | Explicit illustrative UI | Tracked or manually labeled session with provenance | Replace the demonstration with recorded outputs or clearly labeled sample data |
| 12 | YOLOv8 detector and identity tracker on every clip | Proposed architecture | Executed detector/tracker outputs and identity metrics | Current v2 uses MediaPipe and video motion. YOLOv8 is future integration |
| 12 | Ball tracking, court geometry, bounce placement and speed | Proposed features | Labeled trajectories and independent geometry/speed reference | Provide manual review tools while automated validation remains open |
| 12 | Point context and all match shot classes, including lobs | Product scope | Real rally segmentation and labeled match videos | THETIS classifier has 12 categories and no separate lob class |
| 13 | Macro F1 >=0.90 on phone video | Release target | Independent phone test | Current THETIS result is 0.737; test players were reused from v1 |
| 13, 19 | Joint-angle error <=8 degrees | Target | Synchronized independent 3D reference and errors | Estimated landmarks and joint angles can be shown, with accuracy unvalidated |
| 13 | Ball speed error <=5 mph | Target | Synchronized radar or equivalent reference | Do not claim measured speed accuracy |
| 13 | Bounce error <=0.75m | Target | Court-calibrated independent bounce annotations | Manual court tags are distinguishable from model estimates |
| 13 | Shot-choice cue agreement >=80% | Target | Predefined rubric and independent reviewer ratings | Model classification does not establish tactical correctness |
| 14 | $19.99/month, $699/season and four revenue streams | Proposed pricing and offers | Actual offers and transactions, program contracts | Pricing scenarios, with no fabricated purchases |
| 15, 20 | $174 launch, $25 fixed overhead, $0.04/clip and $5.70 variable cost | Budget assumptions | Receipts, provider invoices and measured utilization | Record actual costs and show sensitivity |
| 15 | Break-even at 2 accounts | Correct under stated assumptions | Real cost structure, taxes and fees as applicable | Monthly scenario excludes initial cash recovery and unpaid development labor |
| 16, 17 | November 18 iOS build, website and model target | Earlier target date | Working build, release record and actual completion dates | Give current status. Domain purchase is separate from a deployed service |
| 16 | Visits, first reports, repeat uploads, leads and sales | Measurement plan | Analytics with documented definitions and dated denominators | Display actual analytics only |
| 19 | Five player-separated folds | Proposed method | Completed fold records | v2 currently uses one fixed train/validation/test split |
| 19 | Five-category /100 mechanics score | Proposed rubric | Training-only calibration and independent validation | Show descriptive measures first and withhold unvalidated skill grades |

## Evidence already available

THETIS RGB contains 1,980 clips across 55 participants and 12 shot labels in this experiment. Training uses 37 people and 1,332 clips, validation 8 and 288, and the test benchmark 10 and 360. V2 recognized 265/360 exact strokes, 73.6% accuracy and 0.737 macro F1. V1 recognized 239/360, 66.4%. Slice serves improved from 2/30 to 14/30. Several classes regressed slightly. The ten test participants are reused from the previous release, whose errors informed development. The test is a repeated benchmark, not independent phone validation.

## Customer validation collection kit

Record anonymous response IDs, collection date, respondent role, coaching frequency, barrier, current alternative, product task observed and offered price. Keep optional contact information private and separate. Ask neutrally how the player currently practices, when feedback was last available, which costs matter, and what they would choose after seeing the prototype. Ask whether they would try the product at the stated terms. An expressed intention is not a paid conversion.

For trial conversion, report accepted participants, people who actually received the offer, purchasers, refunds and paid duration. For rosters, record institution, dated source, count, age eligibility, compatible access and overlap between teams/clubs. Your roughly 350 contacts remain an estimated reachable pool until deduplicated.

## Competitor task protocol

Use the same permitted clip and recording conditions accepted by each product. Define the task before testing, such as finding a relevant drill and identifying its purpose within 60 seconds. Log product version, device, pricing tier, task start, success definition, completion time, and failure. An unavailable feature is different from an inaccurate one. Report all attempts. Accuracy comparison needs the same ground-truth labels and scoring definitions. Do not transfer our THETIS classification result into an unsupported claim of superior coaching.

## Presentation route

Use the poster to explain need, product and evidence. On the tablet, show one actual THETIS result, then the upload/analysis workflow and a practice plan whose rule-based source is disclosed. Show market and profit sensitivity, then return to the poster for the conclusion. Use downloaded records if the connection fails. Keep the celebrity story to a brief motivation, allowing the local business case and prototype to carry the argument.
