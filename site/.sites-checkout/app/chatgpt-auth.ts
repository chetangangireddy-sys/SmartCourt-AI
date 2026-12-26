import { env } from 'cloudflare:workers';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sha256Hex } from '../lib/auth-crypto';

export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
  isGuest?: boolean;
  accountId?: string;
};

const USER_ID_HEADER = 'oai-authenticated-user-id';
const USER_EMAIL_HEADER = 'oai-authenticated-user-email';
const USER_FULL_NAME_HEADER = 'oai-authenticated-user-full-name';
const USER_FULL_NAME_ENCODING_HEADER = 'oai-authenticated-user-full-name-encoding';
const PERCENT_ENCODED_UTF8 = 'percent-encoded-utf-8';
const SIGN_IN_PATH = '/signin-with-chatgpt';
const SIGN_OUT_PATH = '/signout-with-chatgpt';
const CALLBACK_PATH = '/callback';
export const GUEST_COOKIE_NAME = 'sc_player_id';
export const AUTH_COOKIE_NAME = 'sc_auth_token';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  const cookieStore = await cookies();

  // Check signed-in SmartCourt D1 account session cookie first (takes precedence over dev proxy headers)
  const authToken = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (authToken && authToken.length >= 24 && env.DB) {
    try {
      const tokenHash = await sha256Hex(authToken);
      const row = await env.DB.prepare(
        'SELECT a.id, a.email, a.player_name, s.expires_at FROM auth_sessions s JOIN player_accounts a ON a.id = s.account_id WHERE s.token_hash = ?'
      )
        .bind(tokenHash)
        .first<{ id: string; email: string; player_name: string | null; expires_at: string }>();
      if (row && Date.parse(row.expires_at) > Date.now()) {
        return {
          userId: `acct_${row.id}`,
          accountId: row.id,
          displayName: row.player_name || row.email,
          email: row.email,
          fullName: row.player_name,
          isGuest: false,
        };
      }
    } catch {
      // Ignore if table not initialized yet; fall through cleanly
    }
  }

  const requestHeaders = await headers();
  const userId = requestHeaders.get(USER_ID_HEADER);
  const email = requestHeaders.get(USER_EMAIL_HEADER);
  if (userId && email) {
    const encodedFullName = requestHeaders.get(USER_FULL_NAME_HEADER);
    const fullName =
      encodedFullName &&
      requestHeaders.get(USER_FULL_NAME_ENCODING_HEADER) === PERCENT_ENCODED_UTF8
        ? safeDecodeURIComponent(encodedFullName)
        : null;

    return {
      userId,
      displayName: fullName ?? email,
      email,
      fullName,
      isGuest: false,
    };
  }

  const guestId = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  if (guestId && UUID_RE.test(guestId)) {
    return {
      userId: `guest_${guestId}`,
      displayName: 'Guest Player',
      email: 'guest@playsmartcourt.com',
      fullName: null,
      isGuest: true,
    };
  }

  return null;
}

export async function requireChatGPTUser(returnTo: string): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;

  const safeReturnTo = safeRelativeReturnPath(returnTo);
  redirect(`/api/service/guest?return_to=${encodeURIComponent(safeReturnTo)}`);
}

export function chatGPTSignInPath(returnTo: string): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_IN_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function chatGPTSignOutPath(returnTo = '/'): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_OUT_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function safeRelativeReturnPath(value: string): string {
  if (!value.startsWith('/') || value.startsWith('//')) return '/';

  let url: URL;
  try {
    url = new URL(value, 'https://app.local');
  } catch {
    return '/';
  }
  if (url.origin !== 'https://app.local') return '/';
  if (isReservedAuthPath(url.pathname)) return '/';

  return `${url.pathname}${url.search}${url.hash}`;
}

function isReservedAuthPath(pathname: string): boolean {
  return pathname === SIGN_IN_PATH || pathname === SIGN_OUT_PATH || pathname === CALLBACK_PATH;
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
