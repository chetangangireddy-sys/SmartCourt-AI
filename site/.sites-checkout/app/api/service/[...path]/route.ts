import { env } from 'cloudflare:workers';
import {
  AUTH_COOKIE_NAME,
  GUEST_COOKIE_NAME,
  getChatGPTUser,
  safeRelativeReturnPath,
} from '../../../chatgpt-auth';
import { hashPassword, sha256Hex, verifyPassword } from '../../../../lib/auth-crypto';
import { ensureD1Schema, getQuotaForUser } from '../../../../lib/d1-schema';

export const dynamic = 'force-dynamic';

const json = (value: unknown, status = 200, extraHeaders?: Record<string, string>) =>
  Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store', ...(extraHeaders || {}) },
  });

const clean = (v: unknown, max = 1000) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_SOURCES = new Set(['mediapipe-world-v1', 'smartcourt-v3-pose']);
const VALID_SETUPS = new Set(['solo', 'partner', 'group']);
const VALID_GOALS = new Set([
  'Consistency',
  'Movement',
  'Serve practice',
  'All-round development',
]);

function makeCookieHeader(
  name: string,
  value: string,
  maxAge: number,
  isHttps: boolean
): string {
  const secure = isHttps ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

async function createAuthSessionCookie(
  db: D1Database,
  accountId: string,
  isHttps: boolean
): Promise<string> {
  const rawToken = `${crypto.randomUUID()}-${crypto.randomUUID()}`;
  const tokenHash = await sha256Hex(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await db
    .prepare(
      'INSERT INTO auth_sessions (token_hash, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
    )
    .bind(tokenHash, accountId, expires.toISOString(), now.toISOString())
    .run();
  return makeCookieHeader(AUTH_COOKIE_NAME, rawToken, 30 * 24 * 60 * 60, isHttps);
}

async function handle(request: Request) {
  const url = new URL(request.url);
  const isHttps = url.protocol === 'https:';
  const path = url.pathname.split('/api/service/')[1]?.split('/').filter(Boolean) || [];

  // 1. Public guest session cookie bootstrap
  if (path[0] === 'guest' && request.method === 'GET') {
    const returnTo = safeRelativeReturnPath(url.searchParams.get('return_to') || '/app');
    const reset = url.searchParams.get('reset') === '1';
    const existing = request.headers
      .get('cookie')
      ?.split(';')
      .map((c) => c.trim())
      .find((c) => c.startsWith(`${GUEST_COOKIE_NAME}=`))
      ?.slice(GUEST_COOKIE_NAME.length + 1);
    const id =
      !reset &&
      existing &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(existing)
        ? existing
        : crypto.randomUUID();
    return new Response(null, {
      status: 302,
      headers: {
        Location: returnTo,
        'Cache-Control': 'private, no-store',
        'Set-Cookie': makeCookieHeader(GUEST_COOKIE_NAME, id, 31536000, isHttps),
      },
    });
  }

  const db = env.DB;
  if (!db) return json({ error: 'Player storage is temporarily unavailable.' }, 503);
  if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    return json({ error: 'This request must come from SmartCourt.' }, 403);
  }

  try {
    await ensureD1Schema(db);

    // 2. Account Auth Routes: signup, signin, signout, delete
    if (path[0] === 'auth') {
      if (path[1] === 'signup' && request.method === 'POST') {
        const body = (await request.json()) as any;
        const email = clean(body.email, 160).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';
        const playerName = clean(body.playerName, 40);
        const ageBand = ['13_to_17_guardian', '18_plus', 'under_13'].includes(body.ageBand)
          ? body.ageBand
          : '13_to_17_guardian';
        const parentEmail = clean(body.parentEmail, 160).toLowerCase();
        const guardianConsent = Boolean(body.guardianConsent);

        if (!EMAIL_RE.test(email)) {
          return json({ error: 'Enter a valid email address.' }, 400);
        }
        if (password.length < 8) {
          return json({ error: 'Choose a password of at least 8 characters.' }, 400);
        }
        if (ageBand === 'under_13') {
          return json(
            {
              error:
                'Players under 13 cannot create an independent account. Ask a parent or guardian to create the account and supervise uploads.',
            },
            400
          );
        }
        if (ageBand === '13_to_17_guardian' && (!EMAIL_RE.test(parentEmail) || !guardianConsent)) {
          return json(
            {
              error:
                'Players ages 13–17 need a parent/guardian email and consent confirmation before creating an account.',
            },
            400
          );
        }

        const existing = await db
          .prepare('SELECT id FROM player_accounts WHERE email = ?')
          .bind(email)
          .first<{ id: string }>();
        if (existing) {
          return json({ error: 'An account with that email already exists. Sign in instead.' }, 409);
        }

        const accountId = crypto.randomUUID();
        const passwordHash = await hashPassword(password);
        const now = new Date().toISOString();
        await db
          .prepare(
            'INSERT INTO player_accounts (id, email, password_hash, player_name, age_band, parent_email, guardian_consent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
          .bind(
            accountId,
            email,
            passwordHash,
            playerName || null,
            ageBand,
            parentEmail || null,
            guardianConsent ? 1 : 0,
            now
          )
          .run();

        // Migrate current guest profile/sessions/credits into the new signed-in account
        const current = await getChatGPTUser();
        const newUserId = `acct_${accountId}`;
        if (current?.isGuest) {
          await db
            .prepare('UPDATE player_sessions SET user_id = ? WHERE user_id = ?')
            .bind(newUserId, current.userId)
            .run();
          await db
            .prepare('UPDATE analysis_credits SET user_id = ? WHERE user_id = ?')
            .bind(newUserId, current.userId)
            .run();
          const guestProf = await db
            .prepare('SELECT settings, updated_at FROM player_profiles WHERE user_id = ?')
            .bind(current.userId)
            .first<{ settings: string; updated_at: string }>();
          if (guestProf) {
            await db
              .prepare(
                'INSERT OR IGNORE INTO player_profiles (user_id, settings, updated_at) VALUES (?, ?, ?)'
              )
              .bind(newUserId, guestProf.settings, guestProf.updated_at)
              .run();
          }
        }

        // Apply optional onboarding preferences submitted directly on signup (hand, setup, goal, skillLevel)
        if (body.hand || body.setup || body.goal || body.skillLevel) {
          const onboardingProfile = {
            name: playerName || clean(body.name, 40),
            hand: body.hand === 'left' ? 'left' : 'right',
            setup: VALID_SETUPS.has(body.setup) ? body.setup : 'solo',
            goal: VALID_GOALS.has(body.goal) ? body.goal : 'Consistency',
            skillLevel: ['Beginner', 'Club / JV', 'Varsity', 'Tournament'].includes(body.skillLevel)
              ? body.skillLevel
              : 'Club / JV',
          };
          await db
            .prepare(
              'INSERT INTO player_profiles (user_id, settings, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings,updated_at=excluded.updated_at'
            )
            .bind(newUserId, JSON.stringify(onboardingProfile), now)
            .run();
        }

        const cookie = await createAuthSessionCookie(db, accountId, isHttps);
        return json(
          { signedIn: true, email, accountId },
          201,
          { 'Set-Cookie': cookie }
        );
      }

      if (path[1] === 'signin' && request.method === 'POST') {
        const body = (await request.json()) as any;
        const email = clean(body.email, 160).toLowerCase();
        const password = typeof body.password === 'string' ? body.password : '';
        if (!EMAIL_RE.test(email) || !password) {
          return json({ error: 'Enter your email and password.' }, 400);
        }
        const acct = await db
          .prepare('SELECT id, email, password_hash, player_name FROM player_accounts WHERE email = ?')
          .bind(email)
          .first<{ id: string; email: string; password_hash: string; player_name: string | null }>();
        if (!acct || !(await verifyPassword(password, acct.password_hash))) {
          return json({ error: 'Invalid email or password.' }, 401);
        }
        const cookie = await createAuthSessionCookie(db, acct.id, isHttps);
        return json(
          { signedIn: true, email: acct.email, accountId: acct.id },
          200,
          { 'Set-Cookie': cookie }
        );
      }

      if (path[1] === 'signout' && request.method === 'POST') {
        const cookieHeader = request.headers.get('cookie') || '';
        const token = cookieHeader
          .split(';')
          .map((c) => c.trim())
          .find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`))
          ?.slice(AUTH_COOKIE_NAME.length + 1);
        if (token) {
          const tokenHash = await sha256Hex(token);
          await db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').bind(tokenHash).run();
        }
        return json(
          { signedOut: true },
          200,
          { 'Set-Cookie': makeCookieHeader(AUTH_COOKIE_NAME, '', 0, isHttps) }
        );
      }

      if (path[1] === 'account' && request.method === 'DELETE') {
        const user = await getChatGPTUser();
        if (!user || !user.accountId) {
          return json({ error: 'Sign in to delete your account.' }, 401);
        }
        const sessRows = await db
          .prepare('SELECT video_key FROM player_sessions WHERE user_id = ?')
          .bind(user.userId)
          .all();
        if (env.BUCKET) {
          for (const row of sessRows.results as Array<{ video_key?: string }>) {
            if (row.video_key) await env.BUCKET.delete(row.video_key);
          }
        }
        await db.prepare('DELETE FROM player_sessions WHERE user_id = ?').bind(user.userId).run();
        await db.prepare('DELETE FROM player_profiles WHERE user_id = ?').bind(user.userId).run();
        await db.prepare('DELETE FROM analysis_credits WHERE user_id = ?').bind(user.userId).run();
        await db.prepare('DELETE FROM auth_sessions WHERE account_id = ?').bind(user.accountId).run();
        await db.prepare('DELETE FROM player_accounts WHERE id = ?').bind(user.accountId).run();
        return json(
          { deleted: true },
          200,
          { 'Set-Cookie': makeCookieHeader(AUTH_COOKIE_NAME, '', 0, isHttps) }
        );
      }
    }

    const user = await getChatGPTUser();
    if (!user) return json({ error: 'Sign in to access your player account.' }, 401);

    if (path[0] === 'account') {
      if (request.method === 'GET') {
        const [p, quota, acct] = await Promise.all([
          db
            .prepare('SELECT settings FROM player_profiles WHERE user_id=?')
            .bind(user.userId)
            .first<{ settings: string }>(),
          getQuotaForUser(db, user.userId, user.accountId),
          user.accountId
            ? db
                .prepare(
                  'SELECT email, age_band, parent_email, plan_tier, subscription_status FROM player_accounts WHERE id = ?'
                )
                .bind(user.accountId)
                .first<{
                  email: string;
                  age_band: string;
                  parent_email: string | null;
                  plan_tier: string;
                  subscription_status: string;
                }>()
            : Promise.resolve(null),
        ]);
        return json({
          displayName: user.fullName || user.displayName || 'Player',
          email: acct?.email || (user.isGuest ? null : user.email),
          isGuest: Boolean(user.isGuest),
          hasAccount: Boolean(user.accountId),
          ageBand: acct?.age_band || null,
          parentEmail: acct?.parent_email || null,
          hasVideoStorage: Boolean(env.BUCKET),
          quota,
          profile: p ? JSON.parse(p.settings) : null,
        });
      }
      if (request.method === 'PUT') {
        const i = (await request.json()) as any;
        const profile = {
          name: clean(i.name, 40),
          hand: i.hand === 'left' ? 'left' : 'right',
          setup: VALID_SETUPS.has(i.setup) ? i.setup : 'solo',
          goal: VALID_GOALS.has(i.goal) ? i.goal : 'Consistency',
          skillLevel: ['Beginner', 'Club / JV', 'Varsity', 'Tournament'].includes(i.skillLevel)
            ? i.skillLevel
            : 'Club / JV',
        };
        await db
          .prepare(
            'INSERT INTO player_profiles (user_id,settings,updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings,updated_at=excluded.updated_at'
          )
          .bind(user.userId, JSON.stringify(profile), new Date().toISOString())
          .run();
        return json({ profile });
      }
    }

    if (path[0] === 'sessions') {
      const id = path[1];
      if (id && !/^[0-9a-f-]{36}$/.test(id)) {
        return json({ error: 'Session not found.' }, 404);
      }
      if (!id && request.method === 'GET') {
        const rows = await db
          .prepare(
            'SELECT id,title,created_at,report,completed,video_key FROM player_sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 100'
          )
          .bind(user.userId)
          .all();
        return json({
          sessions: rows.results.map((r: any) => ({
            id: r.id,
            title: r.title,
            createdAt: r.created_at,
            report: JSON.parse(r.report),
            completed: JSON.parse(r.completed),
            hasVideo: Boolean(r.video_key),
          })),
        });
      }

      if (!id && request.method === 'POST') {
        if (Number(request.headers.get('Content-Length') || 0) > 900000) {
          return json({ error: 'Analysis is too large.' }, 413);
        }
        const i = (await request.json()) as any;
        const rows = i.report?.rows;
        if (
          JSON.stringify(i).length > 900000 ||
          !VALID_SOURCES.has(i.report?.source) ||
          !Array.isArray(rows) ||
          !rows.length ||
          rows.length > 210 ||
          rows.some(
            (r: any) =>
              !Number.isFinite(r.time) ||
              !Number.isFinite(r.inferenceMs) ||
              (r.angle !== null && (!Number.isFinite(r.angle) || r.angle < 0 || r.angle > 180))
          )
        ) {
          return json({ error: 'A valid completed pose report is required.' }, 400);
        }

        const accepted = rows.filter((r: any) => r.angle !== null);
        const coverage = accepted.length / rows.length;
        const minCoverageForSummary = i.report.source === 'smartcourt-v3-pose' ? 0.5 : 0.9;
        const trackingSucceeded =
          coverage >= 0.5 && i.report.classification?.status !== 'insufficient_pose';

        // Check quota BEFORE charging on an accepted clip; failed tracking is NEVER charged
        const quota = await getQuotaForUser(db, user.userId, user.accountId);
        const isSampleOnly = Boolean(i.isSample);
        if (trackingSucceeded && !isSampleOnly && quota.remaining <= 0) {
          return json(
            {
              error: `You have used all ${quota.limitAccepted} accepted analyses in your ${
                quota.planTier === 'trial' ? 'free trial' : 'current billing period'
              }.`,
              quota,
            },
            402
          );
        }

        const report: Record<string, unknown> = {
          source: i.report.source,
          duration: Number(i.report.duration) || 0,
          trimStart: Number.isFinite(i.report.trimStart) ? i.report.trimStart : undefined,
          trimEnd: Number.isFinite(i.report.trimEnd) ? i.report.trimEnd : undefined,
          side: i.report.side === 'left' ? 'left' : 'right',
          setup: VALID_SETUPS.has(i.report.setup) ? i.report.setup : 'solo',
          goal: clean(i.report.goal, 60) || 'Consistency',
          rows: rows.map((r: any) => ({
            time: r.time,
            angle: r.angle,
            wristSpeed: Number.isFinite(r.wristSpeed) ? r.wristSpeed : 0,
            inferenceMs: r.inferenceMs,
          })),
          coverage,
          accepted: accepted.length,
          total: rows.length,
          min:
            coverage >= minCoverageForSummary && accepted.length
              ? Math.min(...accepted.map((r: any) => r.angle))
              : null,
          max:
            coverage >= minCoverageForSummary && accepted.length
              ? Math.max(...accepted.map((r: any) => r.angle))
              : null,
          meanMs: rows.reduce((sum: number, r: any) => sum + r.inferenceMs, 0) / rows.length,
        };
        if (Array.isArray(i.report.qualityFlags)) {
          report.qualityFlags = i.report.qualityFlags.slice(0, 12);
        }
        if (i.report.phaseWindows && typeof i.report.phaseWindows === 'object') {
          report.phaseWindows = i.report.phaseWindows;
        }
        if (i.report.classification && typeof i.report.classification === 'object') {
          report.classification = i.report.classification;
        }
        if (typeof i.report.confirmedStroke === 'string' && i.report.confirmedStroke) {
          report.confirmedStroke = clean(i.report.confirmedStroke, 40);
        }
        if (i.report.coaching && typeof i.report.coaching === 'object') {
          report.coaching = i.report.coaching;
        }
        if ([10, 15, 25].includes(Number(i.report.drillMinutes))) {
          report.drillMinutes = Number(i.report.drillMinutes);
        }
        if (Array.isArray(i.report.events)) {
          report.events = i.report.events.slice(0, 80);
        }
        if (Array.isArray(i.report.rallies)) {
          report.rallies = i.report.rallies.slice(0, 30);
        }
        if (Array.isArray(i.report.overlayFrames)) {
          report.overlayFrames = i.report.overlayFrames.slice(0, 140);
        }
        if (i.report.playerRoi && typeof i.report.playerRoi === 'object') {
          report.playerRoi = i.report.playerRoi;
        }
        if (i.report.courtCalibration && typeof i.report.courtCalibration === 'object') {
          report.courtCalibration = i.report.courtCalibration;
        }
        if (Array.isArray(i.report.bounces)) {
          report.bounces = i.report.bounces.slice(0, 60);
        }
        if (
          typeof i.report.referenceFrameDataUrl === 'string' &&
          i.report.referenceFrameDataUrl.startsWith('data:image/') &&
          i.report.referenceFrameDataUrl.length < 180000
        ) {
          report.referenceFrameDataUrl = i.report.referenceFrameDataUrl;
        }
        if (
          typeof i.report.parentSessionId === 'string' &&
          /^[0-9a-f-]{36}$/.test(i.report.parentSessionId)
        ) {
          report.parentSessionId = i.report.parentSessionId;
        }

        const newId = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        const title = clean(i.title, 80) || 'Tennis practice';
        await db
          .prepare(
            'INSERT INTO player_sessions (id,user_id,title,created_at,report,completed) VALUES (?,?,?,?,?,?)'
          )
          .bind(newId, user.userId, title, createdAt, JSON.stringify(report), '[]')
          .run();

        let creditCharged = false;
        if (!isSampleOnly) {
          const outcome = trackingSucceeded ? 'accepted' : 'withheld_no_charge';
          creditCharged = trackingSucceeded;
          await db
            .prepare(
              'INSERT INTO analysis_credits (id, user_id, session_id, outcome, created_at) VALUES (?, ?, ?, ?, ?)'
            )
            .bind(crypto.randomUUID(), user.userId, newId, outcome, createdAt)
            .run();
        }
        const nextQuota = await getQuotaForUser(db, user.userId, user.accountId);

        return json(
          {
            session: { id: newId, title, createdAt, report, completed: [], hasVideo: false },
            creditCharged,
            quota: nextQuota,
          },
          201
        );
      }

      if (id) {
        const row = await db
          .prepare('SELECT * FROM player_sessions WHERE id=? AND user_id=?')
          .bind(id, user.userId)
          .first<any>();
        if (!row) return json({ error: 'Session not found.' }, 404);

        if (path[2] === 'video' && env.BUCKET) {
          if (request.method === 'PUT') {
            const bytes = Number(request.headers.get('Content-Length'));
            const type = request.headers.get('Content-Type') || '';
            if (
              !Number.isFinite(bytes) ||
              bytes <= 0 ||
              bytes > 50000000 ||
              !['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v'].includes(type)
            ) {
              return json({ error: 'Use MP4, WebM, MOV, or M4V smaller than 50 MB.' }, 400);
            }
            const key = `sessions/${id}/original`;
            await env.BUCKET.put(key, request.body, { httpMetadata: { contentType: type } });
            await db
              .prepare('UPDATE player_sessions SET video_key=?,video_type=? WHERE id=? AND user_id=?')
              .bind(key, type, id, user.userId)
              .run();
            return json({ saved: true });
          }
          if (request.method === 'GET' && row.video_key) {
            const object = await env.BUCKET.get(row.video_key, { range: request.headers });
            if (!object) return json({ error: 'Video not found.' }, 404);
            const h = new Headers({
              'Content-Type': row.video_type || 'video/mp4',
              'Cache-Control': 'private, no-store',
              'Accept-Ranges': 'bytes',
              'X-Content-Type-Options': 'nosniff',
            });
            if (object.range && 'offset' in object.range && 'length' in object.range) {
              h.set(
                'Content-Range',
                `bytes ${object.range.offset}-${object.range.offset! + object.range.length! - 1}/${object.size}`
              );
              return new Response(object.body, { status: 206, headers: h });
            }
            return new Response(object.body, { headers: h });
          }
        }

        if (request.method === 'PATCH') {
          const i = (await request.json()) as any;
          const existingReport = JSON.parse(row.report);
          let reportChanged = false;
          if (typeof i.confirmedStroke === 'string' && i.confirmedStroke) {
            existingReport.confirmedStroke = clean(i.confirmedStroke, 40);
            reportChanged = true;
          }
          if (VALID_SETUPS.has(i.setup)) {
            existingReport.setup = i.setup;
            reportChanged = true;
          }
          if (i.phaseWindows && typeof i.phaseWindows === 'object') {
            existingReport.phaseWindows = i.phaseWindows;
            reportChanged = true;
          }
          if (i.coaching && typeof i.coaching === 'object') {
            existingReport.coaching = i.coaching;
            reportChanged = true;
          }
          if ([10, 15, 25].includes(Number(i.drillMinutes))) {
            existingReport.drillMinutes = Number(i.drillMinutes);
            reportChanged = true;
          }
          if (Array.isArray(i.events)) {
            existingReport.events = i.events.slice(0, 80);
            reportChanged = true;
          }
          if (Array.isArray(i.rallies)) {
            existingReport.rallies = i.rallies.slice(0, 30);
            reportChanged = true;
          }
          if (i.courtCalibration !== undefined) {
            existingReport.courtCalibration = i.courtCalibration;
            reportChanged = true;
          }
          if (Array.isArray(i.bounces)) {
            existingReport.bounces = i.bounces.slice(0, 60);
            reportChanged = true;
          }
          if (
            typeof i.referenceFrameDataUrl === 'string' &&
            i.referenceFrameDataUrl.startsWith('data:image/') &&
            i.referenceFrameDataUrl.length < 180000
          ) {
            existingReport.referenceFrameDataUrl = i.referenceFrameDataUrl;
            reportChanged = true;
          }
          if (['yes', 'somewhat', 'no'].includes(i.drillHelped)) {
            existingReport.drillHelped = i.drillHelped;
            if (typeof i.drillHelpedNote === 'string') {
              existingReport.drillHelpedNote = clean(i.drillHelpedNote, 500);
            }
            reportChanged = true;
          }

          const completed = Array.isArray(i.completed)
            ? [...new Set(i.completed.filter((v: unknown) => [0, 1, 2].includes(Number(v))).map(Number))]
            : JSON.parse(row.completed);

          if (reportChanged) {
            await db
              .prepare('UPDATE player_sessions SET completed=?,report=? WHERE id=? AND user_id=?')
              .bind(JSON.stringify(completed), JSON.stringify(existingReport), id, user.userId)
              .run();
          } else {
            await db
              .prepare('UPDATE player_sessions SET completed=? WHERE id=? AND user_id=?')
              .bind(JSON.stringify(completed), id, user.userId)
              .run();
          }
          return json({ completed, report: existingReport });
        }

        if (request.method === 'DELETE') {
          if (row.video_key && env.BUCKET) await env.BUCKET.delete(row.video_key);
          await db
            .prepare('DELETE FROM player_sessions WHERE id=? AND user_id=?')
            .bind(id, user.userId)
            .run();
          return json({ deleted: true });
        }
      }
    }

    if (path[0] === 'feedback' && request.method === 'POST') {
      const i = (await request.json()) as any;
      if (![1, 2, 3, 4, 5].includes(i.rating) || !clean(i.message)) {
        return json({ error: 'Choose a rating and describe your experience.' }, 400);
      }
      await db
        .prepare(
          'INSERT INTO product_feedback (id,user_id,rating,message,created_at) VALUES (?,?,?,?,?)'
        )
        .bind(
          crypto.randomUUID(),
          user.userId,
          i.rating,
          clean(i.message, 2000),
          new Date().toISOString()
        )
        .run();
      return json({ saved: true }, 201);
    }

    return json({ error: 'Action unavailable.' }, 404);
  } catch (error) {
    console.error(
      'SmartCourt service failure',
      error instanceof Error ? error.message : 'Unknown error'
    );
    return json({ error: 'We could not complete that action. Please try again.' }, 500);
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
