/** An error whose message was written for people, so it can be shown as it is. `cause` keeps what really happened. */
export class UserError extends Error {
  name = 'UserError';
}

const EXPIRED = 'Your session has expired. Sign in again.';
const WAIT = 'Too many tries. Wait a few minutes, then try again.';

/** What to say for the codes Supabase sends. Anything not listed gets the caller's fallback. */
const BY_CODE: Record<string, string> = {
  invalid_credentials: 'That email and password do not match.',
  email_not_confirmed: 'Confirm your email first. Look for the link we sent you.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  email_address_invalid: 'That email address does not look right.',
  signup_disabled: 'New accounts are not open right now.',
  user_banned: 'This account cannot sign in.',
  weak_password: 'Pick a stronger password. Longer is better.',
  same_password: 'Pick a password you have not used before.',
  otp_expired: 'That code is wrong or has expired. Check it, or send a new one.',
  over_email_send_rate_limit: 'We just sent an email. Wait a few minutes before asking for another.',
  over_request_rate_limit: WAIT,
  session_expired: EXPIRED,
  session_not_found: EXPIRED,
  bad_jwt: EXPIRED,
  PGRST301: EXPIRED,
  PGRST303: EXPIRED,
};

// How browsers, iOS, Android and Node each word a request that never got an answer.
const OFFLINE = /failed to fetch|fetch failed|network request failed|load failed|networkerror/i;

/**
 * Turns any error into text for the screen. Raw messages, status numbers and codes never get through:
 * an error nobody planned for shows `fallback`, which should say what did not work and what to do next.
 */
export function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof UserError) return error.message;
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  if (typeof code === 'string') {
    // Raised on purpose by our own database functions, with a message meant for people.
    if (code === 'P0001' && typeof message === 'string') return message;
    if (Object.hasOwn(BY_CODE, code)) return BY_CODE[code];
  }
  if (typeof message === 'string' && OFFLINE.test(message)) return 'You seem to be offline. Check your connection and try again.';
  return fallback;
}
