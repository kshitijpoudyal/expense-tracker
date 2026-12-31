import type { SupabaseClient } from '@supabase/supabase-js';

export type Level = 'info' | 'warn' | 'error';
export type Source = 'app' | 'account' | 'bank' | 'server' | 'daily';
export type Entry = {
  level: Level;
  source: Source;
  event: string;
  message: string;
  userId?: string | null;
  detail?: Record<string, unknown>;
};

/** Logs older than this are deleted by the daily sync. */
const KEEP_DAYS = 30;
/** Saving a log must never hold up what it is about for longer than this. */
const PATIENCE = 2000;

/** Takes out anything that could identify a person or open an account: emails, tokens, keys and long numbers. */
export function redact(text: string) {
  return text
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[a-z]{2,}/gi, '[email]')
    .replace(/\beyJ[\w-]+(\.[\w-]+)*/g, '[token]')
    .replace(/\b(access|public|link|processor)-(sandbox|development|production)-[\w-]+/gi, '[token]')
    .replace(/\bsb_(secret|publishable)_[\w-]+/gi, '[key]')
    .replace(/\bbearer\s+\S+/gi, '[token]')
    .replace(/\b(secret|password|token|apikey|api_key|code)["']?\s*[=:]\s*["']?[^\s"'&,}]+/gi, '$1=[hidden]')
    .replace(/\$\s?\d[\d,]*(\.\d+)?/g, '[amount]')
    .replace(/(?<![\w-])\d{7,}(?![\w-])/g, '[number]');
}

/** Keeps short plain values only, so an object can't carry something private in with it. */
function clean(detail: Record<string, unknown>) {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(detail).slice(0, 20)) {
    if (typeof value === 'number' || typeof value === 'boolean') out[key.slice(0, 40)] = value;
    else if (typeof value === 'string' && value) out[key.slice(0, 40)] = redact(value).slice(0, 2000);
  }
  return out;
}

/** Adds a line to the log the admin panel shows. Never throws: before the logs table exists, nothing is saved. */
export async function log(db: SupabaseClient, entry: Entry) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const insert = db.from('app_logs').insert({
      level: entry.level,
      source: entry.source,
      event: entry.event.slice(0, 60),
      message: redact(entry.message).slice(0, 500),
      user_id: entry.userId ?? null,
      detail: clean(entry.detail ?? {}),
    });
    const late = new Promise<{ error: { message: string } }>((resolve) => {
      timer = setTimeout(() => resolve({ error: { message: 'timed out' } }), PATIENCE);
    });
    const { error } = await Promise.race([insert, late]);
    if (error) console.error('Could not save a log:', error.message);
  } catch (e) {
    console.error('Could not save a log:', e instanceof Error ? e.message : e);
  } finally {
    clearTimeout(timer);
  }
}

export async function deleteOldLogs(db: SupabaseClient) {
  const before = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
  const { error } = await db.from('app_logs').delete().lt('at', before);
  if (error) console.error('Could not delete old logs:', error.message);
}

const recorded = new WeakSet<object>();

/** Logs a failure once, however many places it passes through on its way up. */
export async function logFailure(db: SupabaseClient, e: unknown, entry: Omit<Entry, 'level' | 'message'> & { what: string; level?: Level }) {
  if (e && typeof e === 'object') {
    if (recorded.has(e)) return;
    recorded.add(e);
  }
  const { what, level, detail, ...rest } = entry;
  const failure = describe(e);
  console.error(what, failure.reason);
  await log(db, { ...rest, level: level ?? 'error', message: `${what}: ${failure.reason}`, detail: { ...detail, ...failure.detail } });
}

/** Picks the useful parts of an error by name. Plaid's error object carries the Plaid secret in its headers, so it is never logged whole. */
function describe(e: unknown) {
  const response = (e as { response?: { status?: number; data?: Record<string, unknown> } } | null)?.response;
  const data = response?.data;
  if (data && typeof data === 'object' && typeof data.error_code === 'string') {
    return {
      reason: [data.error_code, data.error_message].filter(Boolean).join(', '),
      detail: { status: response?.status, plaid_type: data.error_type, plaid_code: data.error_code, plaid_request: data.request_id },
    };
  }
  const { message, code, status } = (e ?? {}) as { message?: unknown; code?: unknown; status?: unknown };
  return { reason: typeof message === 'string' && message ? message : 'Unknown error', detail: { status: status ?? response?.status, code } };
}
