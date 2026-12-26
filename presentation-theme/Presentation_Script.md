# SmartCourt live presentation script and rehearsal guide

Use a fully charged tablet, personal hotspot and a 36 x 24 inch poster. Download the presentation, results sheet and sample outputs before leaving. Keep a printed evidence sheet available. Setup is included in the 15 minutes. Rehearse approximately 10 minutes of speaking plus transitions, leaving about 4 minutes for questions.

## 0:00-0:45 — Introduce the business

“I'm Chetan Gangireddy, a tennis player at Rock Hill High School and the creator of SmartCourt. A player can have a court, a phone and the motivation to improve, while still struggling to decide what to practice. SmartCourt is an AI Assisted Tennis Coach built around a simple workflow. Use your own video to understand a session and leave with a focused practice plan.

“The first customer I am targeting is a North Texas junior who receives little regular private coaching. The parent is the payer. Schools and clubs are potential routes to reach those families.”

Point to the poster's target-customer section. Treat your own experience as founder context. Add a real personal example only if it actually happened.

## 0:45-2:00 — Explain the opportunity

“The submitted plan cites local lesson prices of $90 to $125 an hour. Four one-hour lessons would cost $360 to $500 at those rates. That makes affordability worth investigating. It does not tell us how many families would buy SmartCourt.

“Our initial offer is a proposed $19.99 monthly subscription, with three accepted trial clips. I am building around independent practice first. Continuity between private lessons is an additional use case.”

“The Djokovic story in the written plan explains an inspiration about access and opportunity. The local business case needs evidence from the families we intend to serve.”

If genuine responses have been collected, state sample size, dates, recruitment source and the exact result. Otherwise explain the collection process briefly and move to the working product. Do not read sample testimonials as customer evidence.

## 2:00-4:00 — Demonstrate one useful workflow

Open a downloaded or live actual model record. Explain what the input contains, which player was held out, and the dataset's actual label. Show the predicted label and the remaining alternatives. Use all recorded example outcomes, including errors.

“Here is a recorded input and its model output. The research model recognizes 12 stroke categories. The pose tool also produces estimated joint positions. Those are descriptions of movement. A technique-quality score needs additional validation.”

Open a short permitted video in the prototype if the device can run it. Show progress, any withheld measurement, and an export. If startup is slow, use the downloaded record immediately.

“The practice workflow can adapt to a player practicing alone or with a partner. Any drill generated from the current rules is a suggested practice activity. A classification result alone does not prove why a player lost a point.”

Use one clear user question rather than a long tour. For example, ask the judge which practical constraint should shape a practice plan, solo court time or a partner. Follow the selected option in the interface. The choice is about the user workflow, not about guessing technical labels.

## 4:00-5:45 — Present technical evidence

“The updated model correctly identified 265 of 360 test strokes, or 73.6%. Its macro F1 was 0.737. The original CNN scored 66.4% on the same clips. The biggest improvement was slice serve recognition, from 2 correct clips out of 30 to 14 out of 30.

“We used 1,980 controlled THETIS RGB recordings from 55 people. Players were separated into training, validation and test groups. All recordings from one player stayed together. The updated model combines movement timing and video motion with the original CNN.

“These ten test players were also used for the previous release, whose errors informed the changes. I treat this as a repeated benchmark. The next independent evaluation needs new phone recordings.”

Point to the per-stroke results, including weak serve results and slight regressions. Do not call 73.6% a technique accuracy, angle accuracy or tactical accuracy.

## 5:45-6:45 — Explain differentiation

“The proposed differentiation is the connection between reviewing a session and deciding what to practice next, adjusted to who is available. The written comparison identifies capable alternatives, including free products. I have not established superior accuracy against them.

“The fair way to test our workflow is to define a task in advance, use the same eligible clip and device, and record whether a player can identify a useful drill and its purpose within 60 seconds. Each product needs conditions it actually supports.”

Show the task protocol and implemented workflow. State any actual results only after collecting them.

## 6:45-8:15 — Explain customer selection and economics

“Juniors are the users, parents make the buying decision, and programs may refer groups of players. Our current estimate of roughly 350 reachable contacts is an outreach estimate. It needs deduplication before it becomes an eligible customer count.

“The submitted local scenario uses 240 eligible players and 20% conversion, which produces 48 subscribers and $11,514.24 in annualized subscription revenue if each pays for all 12 months. Those are planning inputs. We can change them in the calculator.”

Show low/base/high scenarios without describing any as forecast confidence.

“At the stated $19.99 price, modeled direct cost of $5.70 leaves $14.29 contribution per month. With $25 in modeled monthly fixed expenses, two accounts would cover monthly operations. That calculation excludes recovery of the initial $174 budget, unpaid development labor and unmodeled costs. Actual receipts and measured processing use will replace the budget.”

Demonstrate the sensitivity to fees, usage and subscriber count. A zero-customer scenario earns zero revenue and loses the monthly fixed budget.

## 8:15-9:15 — Explain progress and remaining decisions

“The prototype and the model results are inspectable. The website includes the prediction records and methods, so someone can check the result rather than take a headline on trust.

“The broader product roadmap includes continuous play, ball tracking, placement and shot choice. Each needs its own reference data and evaluation. Our written thresholds remain release targets until those tests are completed.

“Customer evidence will track actual trial activation, repeat use and purchases. Price acceptance cannot be inferred from local income alone.”

## 9:15-10:00 — Close with the business decision

“SmartCourt has a defined customer, a focused prototype and a measurable improvement in stroke recognition. The next business decision is whether families find the workflow useful enough to return and eventually pay.

“I am seeking support for a small, measured local pilot. Its purpose is to establish repeat usage, actual price acceptance and performance on phone footage before expanding the offer. What evidence would you prioritize when evaluating that next step?”

Stop and let the judge ask questions. Do not claim that the pilot has participants or approval unless it does.

## Likely judge questions and defensible answers

| Question | Answer |
| --- | --- |
| Have people paid? | State the actual count. If there have been no payments, say the pricing is proposed and explain the next actual offer. |
| Why 20% conversion? | It is a scenario input. Our purchase conversion will use people who actually received an offer as its denominator. |
| How many eligible players are in your market? | Show verified roster sources if available. Keep the 240-player deck scenario and roughly 350 reachable contacts separate. |
| Is this better than SwingVision? | We have not run a matched accuracy comparison. Describe the workflow and the specific comparison protocol. |
| Does the model meet 0.90 F1? | The current exact-stroke benchmark is 0.737 macro F1. Phone performance requires another test. |
| Are the joints really 3D? | MediaPipe estimates 3D positions from video. Independent depth and angle accuracy have not been measured here. |
| Is the app on the App Store? | State the current build and submission status with an actual dated record. |
| How can this replace a coach? | The intended offer supports independent practice. Its effectiveness as a coaching substitute needs outcome evidence. |
| What is hardest technically? | Generalization to phone footage and valid ball/court measurements. Give the specific reference tests required. |
| What failed? | Slice serves still confuse the classifier, and some classes regressed slightly. Show the confusion matrix. |
| Why should this be pursued? | The affordability problem is plausible, the product workflow is testable and the classifier is implemented. The pilot resolves demand and real-video performance. |

## Rehearsal scoring

Have an adult or classmate use the ten rubric categories while timing setup, speech and questions. Check that the listener can identify the customer, the specific unmet need, the actual demonstrated feature, the measured result and the next business decision. Record one full rehearsal if useful for feedback. A recording is a practice tool, not a requirement stated in the supplied event pages.
