import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const feedback = sqliteTable('product_feedback', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  rating: integer('rating').notNull(),
  message: text('message').notNull(),
  createdAt: text('created_at').notNull(),
});

export const profiles = sqliteTable('player_profiles', {
  userId: text('user_id').primaryKey(),
  settings: text('settings').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = sqliteTable('player_sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  createdAt: text('created_at').notNull(),
  report: text('report').notNull(),
  completed: text('completed').notNull().default('[]'),
  videoKey: text('video_key'),
  videoType: text('video_type'),
});

export const accounts = sqliteTable('player_accounts', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  playerName: text('player_name'),
  ageBand: text('age_band').notNull().default('13_to_17_guardian'),
  parentEmail: text('parent_email'),
  guardianConsent: integer('guardian_consent').notNull().default(0),
  planTier: text('plan_tier').notNull().default('trial'),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  subscriptionStatus: text('subscription_status').notNull().default('none'),
  currentPeriodEnd: text('current_period_end'),
  createdAt: text('created_at').notNull(),
});

export const authSessions = sqliteTable('auth_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountId: text('account_id').notNull(),
  expiresAt: text('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
});

export const billingEvents = sqliteTable('billing_events', {
  eventId: text('event_id').primaryKey(),
  eventType: text('event_type').notNull(),
  accountId: text('account_id'),
  createdAt: text('created_at').notNull(),
});

export const analysisCredits = sqliteTable('analysis_credits', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  sessionId: text('session_id'),
  outcome: text('outcome').notNull(),
  createdAt: text('created_at').notNull(),
});
