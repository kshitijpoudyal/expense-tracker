// The server functions are deployed with the website. The browser reaches them on its own origin;
// the phone apps need the full address.
export const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? (process.env.EXPO_OS === 'web' ? '' : 'https://expense.kshitijstudio.com');

export type LogLine = {
  level: 'info' | 'warn' | 'error';
  source: 'app' | 'account';
  event: string;
  message: string;
  detail?: Record<string, unknown>;
};

/** Something that breaks over and over shouldn't send hundreds of lines. */
const PER_MINUTE = 20;
let sent: number[] = [];
let lastToken = '';

/**
 * Sends a line to the log in the admin panel, without waiting for it. Nothing is sent while developing.
 * The server takes out emails, tokens and amounts, but don't put any in `message` or `detail` to begin with.
 */
export function sendLog(line: LogLine, token = lastToken) {
  if (__DEV__ && process.env.NODE_ENV !== 'test') return;
  if (process.env.EXPO_OS === 'web' && typeof window === 'undefined') return;
  const now = Date.now();
  sent = sent.filter((at) => now - at < 60_000);
  if (sent.length >= PER_MINUTE) return;
  sent.push(now);
  fetch(`${API_BASE}/api/log`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...line, message: line.message.slice(0, 500), detail: { ...line.detail, platform: process.env.EXPO_OS } }),
    // Lets the line out even when the page is closing.
    keepalive: true,
  }).catch(() => {});
}

/** What each request to Supabase's sign-in service is for: its event name, and how to say it went well or badly. */
const ACCOUNT: Record<string, [event: string, done: string, failed: string]> = {
  'token?password': ['sign_in', 'Signed in', 'Could not sign in'],
  'token?refresh_token': ['session', '', 'Could not stay signed in'],
  signup: ['sign_up', 'Created an account', 'Could not create an account'],
  recover: ['reset_email', 'Asked for a password reset email', 'Could not send a password reset email'],
  verify: ['reset_code', 'Entered a correct reset code', 'Entered a reset code that did not work'],
  user: ['password', 'Saved a new password', 'Could not save a new password'],
  logout: ['sign_out', 'Signed out', 'Could not sign out'],
};

/** Works out what to log about a Supabase request, from everything but what was sent in it. Null when there is nothing worth saying. */
export function describeRequest(method: string, address: string, status: number, body: unknown): LogLine | null {
  const url = new URL(address);
  const ok = status >= 200 && status < 300;
  const answer = (body ?? {}) as { message?: unknown; msg?: unknown; error_description?: unknown; code?: unknown; error_code?: unknown };
  const said = [answer.msg, answer.message, answer.error_description].find((m) => typeof m === 'string' && m) as string | undefined;
  const code = [answer.error_code, answer.code].find((c) => typeof c === 'string');
  const reason = said ?? (status ? `HTTP ${status}` : 'no connection');
  const level = ok ? 'info' : status >= 500 || status === 0 ? 'error' : 'warn';

  if (url.pathname.startsWith('/auth/v1/')) {
    const path = url.pathname.slice('/auth/v1/'.length);
    const known = ACCOUNT[path === 'token' ? `token?${url.searchParams.get('grant_type')}` : path];
    if (!known || (path === 'user' && method === 'GET')) return null;
    const [event, done, failed] = known;
    if (ok) return done ? { level, source: 'account', event: `account.${event}`, message: done } : null;
    return { level, source: 'account', event: `account.${event}_failed`, message: `${failed}: ${reason}`, detail: { status, code } };
  }

  if (ok || !url.pathname.startsWith('/rest/v1/')) return null;
  // The table's name only: the rest of the address holds what was being looked for.
  const table = url.pathname.slice('/rest/v1/'.length);
  // The panel's own requests are left out, or a failing log would keep adding to itself.
  if (/^(app_logs|rpc\/(is_admin|admin_people|admin_users))$/.test(table)) return null;
  return { level: 'error', source: 'app', event: 'app.database_failed', message: `${method === 'GET' ? 'Could not read' : 'Could not save'} ${table}: ${reason}`, detail: { table, method, status, code } };
}

/** `fetch` for Supabase, logging sign-ins and anything that fails. It never changes the answer. */
export const loggedFetch: typeof fetch = async (input, init) => {
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? 'GET';
  const token = new Headers(init?.headers).get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (token.startsWith('ey')) lastToken = token;
  try {
    const response = await fetch(input, init);
    // Read from a copy, and only after handing back the original.
    if (!response.ok || address.includes('/auth/v1/')) report(response.clone()).catch(() => {});
    return response;
  } catch (e) {
    // A request the app itself called off is not a failure.
    if ((e as Error)?.name !== 'AbortError') {
      const line = describeRequest(method, address, 0, null);
      if (line) sendLog(line, token);
    }
    throw e;
  }

  async function report(copy: Response) {
    const body = await copy.json().catch(() => null);
    // Signing in answers with the new session, which says who it was.
    const fresh = copy.ok && typeof body?.access_token === 'string' ? body.access_token : null;
    if (fresh) lastToken = fresh;
    const line = describeRequest(method, address, copy.status, body);
    if (line) sendLog(line, fresh ?? token);
    if (copy.ok && address.includes('/auth/v1/logout')) lastToken = '';
  }
};

/** Logs crashes nobody caught. Call once, when the app starts. */
export function logCrashes() {
  const crashed = (e: unknown, fatal?: boolean) => {
    const error = e as Error | undefined;
    sendLog({ level: 'error', source: 'app', event: 'app.crashed', message: `Something broke: ${error?.message ?? String(e)}`, detail: { name: error?.name, stack: error?.stack?.slice(0, 2000), fatal } });
  };
  if (process.env.EXPO_OS === 'web') {
    if (typeof window === 'undefined') return;
    window.addEventListener('error', (e) => {
      if (e.error) crashed(e.error);
    });
    window.addEventListener('unhandledrejection', (e) => crashed(e.reason));
    return;
  }
  const { ErrorUtils } = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } };
  const before = ErrorUtils?.getGlobalHandler();
  ErrorUtils?.setGlobalHandler((e, fatal) => {
    crashed(e, fatal);
    before?.(e, fatal);
  });
}
