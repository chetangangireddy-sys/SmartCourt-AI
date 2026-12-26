export const FREE_TRIAL_LIMIT = 3;
export const INDIVIDUAL_MONTHLY_LIMIT = 30;

let schemaReady = false;

export async function ensureD1Schema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  const statements = [
    'CREATE TABLE IF NOT EXISTS product_feedback (id text PRIMARY KEY NOT NULL, user_id text NOT NULL, rating integer NOT NULL, message text NOT NULL, created_at text NOT NULL)',
    'CREATE TABLE IF NOT EXISTS player_profiles (user_id text PRIMARY KEY NOT NULL, settings text NOT NULL, updated_at text NOT NULL)',
    "CREATE TABLE IF NOT EXISTS player_sessions (id text PRIMARY KEY NOT NULL, user_id text NOT NULL, title text NOT NULL, created_at text NOT NULL, report text NOT NULL, completed text DEFAULT '[]' NOT NULL, video_key text, video_type text)",
    "CREATE TABLE IF NOT EXISTS player_accounts (id text PRIMARY KEY NOT NULL, email text UNIQUE NOT NULL, password_hash text NOT NULL, player_name text, age_band text NOT NULL DEFAULT '13_to_17_guardian', parent_email text, guardian_consent integer NOT NULL DEFAULT 0, plan_tier text NOT NULL DEFAULT 'trial', stripe_customer_id text, stripe_subscription_id text, subscription_status text NOT NULL DEFAULT 'none', current_period_end text, created_at text NOT NULL)",
    'CREATE TABLE IF NOT EXISTS auth_sessions (token_hash text PRIMARY KEY NOT NULL, account_id text NOT NULL, expires_at text NOT NULL, created_at text NOT NULL)',
    'CREATE TABLE IF NOT EXISTS billing_events (event_id text PRIMARY KEY NOT NULL, event_type text NOT NULL, account_id text, created_at text NOT NULL)',
    'CREATE TABLE IF NOT EXISTS analysis_credits (id text PRIMARY KEY NOT NULL, user_id text NOT NULL, session_id text, outcome text NOT NULL, created_at text NOT NULL)',
  ];
  for (const sql of statements) {
    await db.prepare(sql).run();
  }
  schemaReady = true;
}

export interface QuotaSummary {
  planTier: 'trial' | 'individual_monthly' | 'team_pilot';
  subscriptionStatus: string;
  usedAccepted: number;
  limitAccepted: number;
  remaining: number;
  withheldCount: number;
}

export async function getQuotaForUser(
  db: D1Database,
  userId: string,
  accountId?: string
): Promise<QuotaSummary> {
  let planTier: QuotaSummary['planTier'] = 'trial';
  let subscriptionStatus = 'none';

  if (accountId) {
    const acct = await db
      .prepare(
        'SELECT plan_tier, subscription_status FROM player_accounts WHERE id = ?'
      )
      .bind(accountId)
      .first<{ plan_tier: string; subscription_status: string }>();
    if (acct) {
      subscriptionStatus = acct.subscription_status || 'none';
      if (
        acct.plan_tier === 'individual_monthly' &&
        (subscriptionStatus === 'active' || subscriptionStatus === 'trialing')
      ) {
        planTier = 'individual_monthly';
      } else if (
        acct.plan_tier === 'team_pilot' &&
        subscriptionStatus === 'active'
      ) {
        planTier = 'team_pilot';
      }
    }
  }

  const limitAccepted =
    planTier === 'individual_monthly'
      ? INDIVIDUAL_MONTHLY_LIMIT
      : planTier === 'team_pilot'
        ? 30
        : FREE_TRIAL_LIMIT;

  const sinceIso =
    planTier === 'trial'
      ? '1970-01-01T00:00:00.000Z'
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const row = await db
    .prepare(
      "SELECT SUM(CASE WHEN outcome = 'accepted' THEN 1 ELSE 0 END) AS accepted_cnt, SUM(CASE WHEN outcome = 'withheld_no_charge' THEN 1 ELSE 0 END) AS withheld_cnt FROM analysis_credits WHERE user_id = ? AND created_at >= ?"
    )
    .bind(userId, sinceIso)
    .first<{ accepted_cnt: number | null; withheld_cnt: number | null }>();

  const usedAccepted = Number(row?.accepted_cnt || 0);
  const withheldCount = Number(row?.withheld_cnt || 0);
  return {
    planTier,
    subscriptionStatus,
    usedAccepted,
    limitAccepted,
    remaining: Math.max(0, limitAccepted - usedAccepted),
    withheldCount,
  };
}
