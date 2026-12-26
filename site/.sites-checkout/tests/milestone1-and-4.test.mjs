import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyStripeWebhookSignature } from '../lib/auth-crypto.ts';
import { computeCourtHomography, projectVideoToCourt } from '../lib/court-calibration.ts';
import {
  compareRetestSessions,
  buildStructuredCoachingReport,
  buildForehandPatternSummary,
  qualityFlagMessage,
} from '../lib/tennis-coaching.ts';

const tmpDir = mkdtempSync(join(tmpdir(), 'sc-pose-'));
const bundledPosePath = join(tmpDir, 'pose-pipeline.mjs');
execFileSync('npx', ['esbuild', 'lib/pose-pipeline.ts', '--bundle', '--format=esm', `--outfile=${bundledPosePath}`], {
  cwd: process.cwd(),
  stdio: 'ignore',
});
const { computePhaseWindows, groupShotsIntoRallies } = await import(pathToFileURL(bundledPosePath).href);
test.after(() => {
  rmSync(tmpDir, { recursive: true, force: true });
});

const BASE = 'http://127.0.0.1:5173';

function extractCookie(res, name) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  for (const header of raw) {
    const first = header.split(';')[0];
    if (first.startsWith(`${name}=`)) {
      return first.slice(name.length + 1);
    }
  }
  return null;
}

function makeRows(count = 10, acceptedCount = 10) {
  return Array.from({ length: count }, (_, idx) => ({
    time: Number((idx * 0.1).toFixed(2)),
    angle: idx < acceptedCount ? 115 + (idx % 5) * 6 : null,
    wristSpeed: idx === 5 ? 2.4 : 0.6,
    inferenceMs: 12,
  }));
}

function makeClassification(overrides = {}) {
  const stroke = overrides.stroke || 'forehand_flat';
  const coverage = overrides.coverage ?? 1.0;
  return {
    status: overrides.status || (coverage >= 0.5 ? 'ok' : 'insufficient_pose'),
    prediction: stroke,
    confidenceBand: overrides.confidenceBand || 'clear',
    margin: overrides.margin ?? 0.45,
    coverage,
    ranked: [
      { stroke, probability: 0.68, score: 1.5 },
      { stroke: 'forehand_openstands', probability: 0.23, score: 1.05 },
    ],
    kinematics: {
      dominantHand: overrides.side || 'right',
      dominantElbowPeak: overrides.elbowPeak ?? 138,
      dominantElbowFinish: 125,
      dominantElbowRange: [95, 145],
      shoulderTurnDeg: overrides.shoulderTurnDeg ?? 42,
      kneeFlexMin: overrides.kneeFlexMin ?? 132,
      kneeFlexMax: 168,
      peakWristAboveNose: 0.02,
      peakWristAboveShoulder: 0.12,
      minTwoHandDistance: 0.45,
    },
  };
}

function buildValidSessionPayload(overrides = {}) {
  const rows = overrides.rows || makeRows(10, 10);
  const side = overrides.side || 'right';
  const setup = overrides.setup || 'solo';
  const duration = 1.0;
  const phaseWindows = computePhaseWindows(rows, 0, duration, overrides.manualContact ?? null);
  const classification = overrides.classification || makeClassification({
    stroke: overrides.stroke || 'forehand_flat',
    side,
    elbowPeak: overrides.elbowPeak ?? 138,
    coverage: rows.filter((r) => r.angle !== null).length / rows.length,
  });
  const coaching = buildStructuredCoachingReport(
    overrides.stroke || 'forehand_flat',
    classification,
    phaseWindows,
    overrides.qualityFlags || [],
    setup,
    'Consistency'
  );
  return {
    title: overrides.title || 'Baseline Forehand',
    isSample: Boolean(overrides.isSample),
    report: {
      source: 'smartcourt-v3-pose',
      duration,
      trimStart: 0,
      trimEnd: duration,
      side,
      setup,
      goal: 'Consistency',
      rows,
      phaseWindows,
      qualityFlags: overrides.qualityFlags || [],
      classification,
      confirmedStroke: overrides.stroke || 'forehand_flat',
      coaching,
      ...(overrides.parentSessionId ? { parentSessionId: overrides.parentSessionId } : {}),
    },
  };
}

test('Structured coaching, phase windows, quality flags, and retest comparability work cleanly', async () => {
  const rows = makeRows(12, 12);
  const phases = computePhaseWindows(rows, 0, 1.1, 0.55);
  assert.equal(phases.manual_contact_override, 0.55);
  assert.equal(phases.peak_wrist_timestamp, 0.55);
  assert.ok(phases.contact_window[0] <= 0.55 && phases.contact_window[1] >= 0.55);

  assert.ok(qualityFlagMessage('low_pose_coverage').includes('Fewer than half'));
  assert.ok(qualityFlagMessage('handedness_mismatch').length > 10);

  const base = buildValidSessionPayload({
    classification: makeClassification({ elbowPeak: 105, shoulderTurnDeg: 58, kneeFlexMin: 128 }),
  });
  const retestGood = buildValidSessionPayload({
    side: 'right',
    setup: 'partner',
    classification: makeClassification({ elbowPeak: 121, shoulderTurnDeg: 58, kneeFlexMin: 128 }),
  });
  const cmpGood = compareRetestSessions(
    { ...base.report, coverage: 1, min: 112, max: 140 },
    { ...retestGood.report, coverage: 1, min: 118, max: 145 }
  );
  assert.equal(cmpGood.comparable, true);
  assert.equal(cmpGood.deltaText, '+16°');

  const retestMismatch = buildValidSessionPayload({ stroke: 'flat_service', side: 'left' });
  const cmpBad = compareRetestSessions(
    { ...base.report, coverage: 1, min: 112, max: 140 },
    { ...retestMismatch.report, coverage: 1, min: 90, max: 165 }
  );
  assert.equal(cmpBad.comparable, false);
  assert.ok(cmpBad.reasons.length >= 2);

  // Stage 2 homography math
  const corners = [
    { x: 0.3, y: 0.2 },
    { x: 0.7, y: 0.2 },
    { x: 0.9, y: 0.85 },
    { x: 0.1, y: 0.85 },
  ];
  const H = computeCourtHomography(corners);
  assert.ok(H, 'Homography should solve cleanly');
  const nearMid = projectVideoToCourt(H, 0.5, 0.85);
  assert.ok(nearMid && nearMid.inBounds);
  assert.ok(Math.abs(nearMid.u - 0.5) < 0.05 && Math.abs(nearMid.v - 1.0) < 0.05);
  const wideOut = projectVideoToCourt(H, 0.01, 0.85);
  assert.ok(wideOut && wideOut.inBounds === false);

  // Rally grouping across shots separated by > 3.8s
  const sampleEvents = [
    { id: 's1', startTime: 0.4, peakTime: 0.9, endTime: 1.4, predictedStroke: 'forehand_flat', confirmedStroke: 'forehand_flat', confidenceBand: 'clear', margin: 0.4, elbowAtPeak: 110, shoulderTurnDeg: 52, source: 'auto', rallyId: null, accepted: true },
    { id: 's2', startTime: 2.0, peakTime: 2.5, endTime: 3.0, predictedStroke: 'forehand_flat', confirmedStroke: 'forehand_flat', confidenceBand: 'clear', margin: 0.4, elbowAtPeak: 112, shoulderTurnDeg: 50, source: 'auto', rallyId: null, accepted: true },
    { id: 's3', startTime: 7.4, peakTime: 8.0, endTime: 8.5, predictedStroke: 'forehand_openstands', confirmedStroke: 'forehand_openstands', confidenceBand: 'manual', margin: 1.0, elbowAtPeak: 120, shoulderTurnDeg: 54, source: 'manual', rallyId: null, accepted: true },
  ];
  const grouped = groupShotsIntoRallies(sampleEvents);
  assert.equal(grouped.rallies.length, 2);
  assert.equal(grouped.rallies[0].shotIds.length, 2);
  assert.equal(grouped.events[2].rallyId, grouped.rallies[1].id);

  // Multi-rep forehand pattern summary + 25 min drill adaptation
  const fhSummary = buildForehandPatternSummary(grouped.events, base.report.classification);
  assert.equal(fhSummary.usableReps.length, 3);
  assert.ok(fhSummary.observedPattern.includes('3 usable forehand reps'));
  assert.ok(fhSummary.coachExplanation.toLowerCase().includes('possible explanation'));

  const drill25 = buildStructuredCoachingReport(
    'forehand_flat',
    base.report.classification,
    phases,
    [],
    'partner',
    'Consistency',
    25
  );
  assert.equal(drill25.drill.totalMinutes, 25);
});

test('Stripe webhook HMAC-SHA256 verification accepts valid signature and rejects tampered/expired payloads', async () => {
  const secret = 'whsec_test_smartcourt_12345';
  const payload = JSON.stringify({ id: 'evt_test_1', type: 'checkout.session.completed' });
  const ts = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');

  const valid = await verifyStripeWebhookSignature(payload, `t=${ts},v1=${sig}`, secret);
  assert.equal(valid.valid, true);

  const tampered = await verifyStripeWebhookSignature(`${payload} `, `t=${ts},v1=${sig}`, secret);
  assert.equal(tampered.valid, false);

  const staleTs = ts - 1000;
  const staleSig = createHmac('sha256', secret).update(`${staleTs}.${payload}`).digest('hex');
  const stale = await verifyStripeWebhookSignature(payload, `t=${staleTs},v1=${staleSig}`, secret);
  assert.equal(stale.valid, false);
});

test('Milestone 1 + 4 end-to-end API flow: age rules, migration, quota, isolation, retest, billing guard, delete', async () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const emailA = `playerA.${suffix}@example.com`;
  const emailB = `playerB.${suffix}@example.com`;
  const pw = 'TennisCoach2026!';

  // 1. Bootstrap guest session and create 1 sample + 1 withheld before signing up
  const guestBoot = await fetch(`${BASE}/api/service/guest?return_to=/app`, { redirect: 'manual' });
  assert.equal(guestBoot.status, 302);
  const guestCookieVal = extractCookie(guestBoot, 'sc_player_id');
  assert.ok(guestCookieVal, 'Expected guest cookie');
  const guestCookie = `sc_player_id=${guestCookieVal}`;

  // 2. Under-13 independent account is rejected; 13-17 missing parent consent rejected
  const under13Res = await fetch(`${BASE}/api/service/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: guestCookie },
    body: JSON.stringify({ email: emailA, password: pw, ageBand: 'under_13' }),
  });
  assert.equal(under13Res.status, 400);

  const noGuardianRes = await fetch(`${BASE}/api/service/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: guestCookie },
    body: JSON.stringify({
      email: emailA,
      password: pw,
      ageBand: '13_to_17_guardian',
      parentEmail: 'parent@example.com',
      guardianConsent: false,
    }),
  });
  assert.equal(noGuardianRes.status, 400);

  // Guest creates a baseline session that should migrate into Account A
  const guestSessRes = await fetch(`${BASE}/api/service/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: guestCookie },
    body: JSON.stringify(buildValidSessionPayload({ title: 'Guest Pre-Signup Baseline' })),
  });
  assert.equal(guestSessRes.status, 201);
  const guestSessJson = await guestSessRes.json();
  assert.equal(guestSessJson.creditCharged, true);
  assert.equal(guestSessJson.quota.usedAccepted, 1);
  assert.equal(guestSessJson.quota.remaining, 2);

  // 3. Account A signs up with guardian consent -> migrates 1 credit + 1 session
  const signupA = await fetch(`${BASE}/api/service/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: guestCookie },
    body: JSON.stringify({
      email: emailA,
      password: pw,
      playerName: 'Jordan Test',
      ageBand: '13_to_17_guardian',
      parentEmail: 'parentA@example.com',
      guardianConsent: true,
    }),
  });
  assert.equal(signupA.status, 201);
  const authValA = extractCookie(signupA, 'sc_auth_token');
  assert.ok(authValA, 'Expected sc_auth_token cookie');
  const cookieA = `sc_auth_token=${authValA}`;

  const acctA = await (await fetch(`${BASE}/api/service/account`, { headers: { Cookie: cookieA } })).json();
  assert.equal(acctA.hasAccount, true);
  assert.equal(acctA.quota.usedAccepted, 1);
  assert.equal(acctA.quota.remaining, 2);

  // 4. Account A uses remaining 2 free accepted clips (retest linked to baseline)
  const clip2 = await fetch(`${BASE}/api/service/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify(
      buildValidSessionPayload({
        title: 'Retest Forehand 1',
        parentSessionId: guestSessJson.session.id,
      })
    ),
  });
  assert.equal(clip2.status, 201);

  const clip3 = await fetch(`${BASE}/api/service/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify(buildValidSessionPayload({ title: 'Third Forehand' })),
  });
  assert.equal(clip3.status, 201);
  const clip3Json = await clip3.json();
  assert.equal(clip3Json.quota.remaining, 0);

  // 5. 4th accepted non-sample clip MUST fail with HTTP 402
  const clip4 = await fetch(`${BASE}/api/service/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify(buildValidSessionPayload({ title: 'Fourth Forehand Over Limit' })),
  });
  assert.equal(clip4.status, 402);

  // 6. Withheld tracking (coverage < 0.5) MUST still save with creditCharged: false even at 0 quota
  const withheldRes = await fetch(`${BASE}/api/service/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify(
      buildValidSessionPayload({
        title: 'Low Visibility Clip',
        rows: makeRows(10, 3), // 30% coverage
        classification: makeClassification({ coverage: 0.3, status: 'insufficient_pose' }),
      })
    ),
  });
  assert.equal(withheldRes.status, 201);
  const withheldJson = await withheldRes.json();
  assert.equal(withheldJson.creditCharged, false);
  assert.equal(withheldJson.quota.remaining, 0);

  // 7. Sample clip MUST still be free even at 0 quota
  const sampleRes = await fetch(`${BASE}/api/service/sessions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify(buildValidSessionPayload({ title: 'Sample Check', isSample: true })),
  });
  assert.equal(sampleRes.status, 201);
  assert.equal((await sampleRes.json()).creditCharged, false);

  // 8. Patch drillHelped feedback, shot events, rallies, calibration & drillMinutes on retest
  const clip2Json = await clip2.json();
  const patchRes = await fetch(`${BASE}/api/service/sessions/${clip2Json.session.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify({
      drillHelped: 'yes',
      confirmedStroke: 'forehand_openstands',
      drillMinutes: 25,
      events: [
        { id: 'm1', startTime: 0.2, peakTime: 0.6, endTime: 0.9, predictedStroke: null, confirmedStroke: 'forehand_openstands', confidenceBand: 'manual', margin: 1, elbowAtPeak: 122, shoulderTurnDeg: 48, source: 'manual', rallyId: 'rally-1', accepted: true },
      ],
      bounces: [
        { id: 'b1', time: 0.85, videoX: 0.5, videoY: 0.6, courtU: 0.52, courtV: 0.78, inBounds: true, label: 'Bounce @ 0.85s', source: 'manual' },
      ],
    }),
  });
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.report.drillHelped, 'yes');
  assert.equal(patched.report.confirmedStroke, 'forehand_openstands');
  assert.equal(patched.report.drillMinutes, 25);
  assert.equal(patched.report.events.length, 1);
  assert.equal(patched.report.events[0].source, 'manual');
  assert.equal(patched.report.bounces.length, 1);

  // 9. Account B signup & cross-account isolation
  const signupB = await fetch(`${BASE}/api/service/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ email: emailB, password: pw, ageBand: '18_plus' }),
  });
  assert.equal(signupB.status, 201);
  const cookieB = `sc_auth_token=${extractCookie(signupB, 'sc_auth_token')}`;

  const listB = await (await fetch(`${BASE}/api/service/sessions`, { headers: { Cookie: cookieB } })).json();
  assert.equal(listB.sessions.length, 0);

  const crossPatch = await fetch(`${BASE}/api/service/sessions/${clip2Json.session.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieB },
    body: JSON.stringify({ drillHelped: 'not_yet' }),
  });
  assert.equal(crossPatch.status, 404);

  // 10. Billing status & unconfigured test checkout guardrails
  const billStatus = await (await fetch(`${BASE}/api/billing/status`, { headers: { Cookie: cookieA } })).json();
  assert.equal(billStatus.signedInAccount, true);
  assert.equal(billStatus.liveChargingEnabled, false);

  const checkoutTry = await fetch(`${BASE}/api/billing/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: cookieA },
    body: JSON.stringify({}),
  });
  assert.equal(checkoutTry.status, 503); // Stripe test keys intentionally unset by default

  const badWebhook = await fetch(`${BASE}/api/billing/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=bad' },
    body: '{}',
  });
  assert.equal(badWebhook.status, 400);

  // 11. Signout -> Signin -> Delete account -> Signin fails
  const signoutA = await fetch(`${BASE}/api/service/auth/signout`, {
    method: 'POST',
    headers: { Origin: BASE, Cookie: cookieA },
  });
  assert.equal(signoutA.status, 200);

  const signinA = await fetch(`${BASE}/api/service/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ email: emailA, password: pw }),
  });
  assert.equal(signinA.status, 200);
  const cookieA2 = `sc_auth_token=${extractCookie(signinA, 'sc_auth_token')}`;

  const delA = await fetch(`${BASE}/api/service/auth/account`, {
    method: 'DELETE',
    headers: { Origin: BASE, Cookie: cookieA2 },
  });
  assert.equal(delA.status, 200);

  const signinAfterDelA = await fetch(`${BASE}/api/service/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ email: emailA, password: pw }),
  });
  assert.equal(signinAfterDelA.status, 401);

  // Clean up account B too
  const delB = await fetch(`${BASE}/api/service/auth/account`, {
    method: 'DELETE',
    headers: { Origin: BASE, Cookie: cookieB },
  });
  assert.equal(delB.status, 200);
});
