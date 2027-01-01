import { useEffect, useRef, useState } from 'react';

import { dayHeading, fullDate, isoDate, timeAgo } from '@/lib/format';
import { supabase } from '@/lib/supabase';

import type { IconName } from './types';

export type Level = 'info' | 'warn' | 'error';
export type Source = 'app' | 'account' | 'bank' | 'server' | 'daily';
export type Log = {
  id: number;
  at: string;
  level: Level;
  source: Source;
  event: string;
  message: string;
  user_id: string | null;
  detail: Record<string, string | number | boolean>;
};
export type LogFilters = { level: Level | 'all'; source: Source | 'all'; /** Whose lines, by user id. */ person: string; text: string };

export const ALL_LOGS: LogFilters = { level: 'all', source: 'all', person: 'all', text: '' };
export const LEVELS: Record<Level, { name: string; plural: string; icon: IconName }> = {
  error: { name: 'Error', plural: 'Errors', icon: 'alert-circle-outline' },
  warn: { name: 'Warning', plural: 'Warnings', icon: 'warning-outline' },
  info: { name: 'Info', plural: 'Info', icon: 'checkmark-circle-outline' },
};
export const SOURCES: Record<Source, string> = { app: 'App', account: 'Sign-in', bank: 'Banks', server: 'Server', daily: 'Daily sync' };

const PAGE = 100;
/** How long to wait after a key is pressed before searching. */
const PAUSE = 300;

export type Summary = { errors: number; signIns: number; daily: Pick<Log, 'at' | 'level'> | null };
type Loaded = { key: string; logs: Log[]; more: boolean };

/** The log, newest first, narrowed by `filters`, with a summary of the last day. */
export function useLogs() {
  const [filters, setFilters] = useState(ALL_LOGS);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const key = JSON.stringify(filters);
  // Only the newest question's answer is shown, however the answers arrive.
  const asked = useRef(0);

  useEffect(() => {
    const turn = ++asked.current;
    const timer = setTimeout(
      async () => {
        setBusy(true);
        try {
          const logs = await fetchLogs(filters);
          if (turn !== asked.current) return;
          setLoaded({ key, logs, more: logs.length === PAGE });
          setError(null);
        } catch {
          if (turn === asked.current) setError('We could not load the log. Try again in a few minutes.');
        } finally {
          if (turn === asked.current) setBusy(false);
        }
      },
      filters.text ? PAUSE : 0,
    );
    return () => clearTimeout(timer);
    // `key` stands for the filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchSummary(), fetchPeople()]).then(
      ([nextSummary, nextPeople]) => {
        if (cancelled) return;
        setSummary(nextSummary);
        setPeople(nextPeople);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [round]);

  return {
    filters,
    setFilters: (change: Partial<LogFilters>) => setFilters((f) => ({ ...f, ...change })),
    logs: loaded?.logs ?? null,
    more: Boolean(loaded?.more) && loaded?.key === key,
    summary,
    busy,
    error,
    people,
    nameOf: (log: Log) => (log.user_id ? (people[log.user_id] ?? 'Someone') : log.source === 'daily' ? 'Automatic' : 'Not signed in'),
    refresh: () => setRound((r) => r + 1),
    loadMore: async () => {
      if (!loaded || busy) return;
      const turn = ++asked.current;
      setBusy(true);
      try {
        const next = await fetchLogs(filters, loaded.logs.at(-1)?.id);
        if (turn !== asked.current) return;
        setLoaded({ key, logs: [...loaded.logs, ...next], more: next.length === PAGE });
        setError(null);
      } catch {
        if (turn === asked.current) setError('We could not load more. Try again in a few minutes.');
      } finally {
        if (turn === asked.current) setBusy(false);
      }
    },
  };
}

async function fetchLogs({ level, source, person, text }: LogFilters, before?: number): Promise<Log[]> {
  const words = text.trim();
  if (!supabase) {
    return sampleLogs().filter((l) => (level === 'all' || l.level === level) && (source === 'all' || l.source === source) && (person === 'all' || l.user_id === person) && l.message.toLowerCase().includes(words.toLowerCase()));
  }
  let query = supabase.from('app_logs').select('id, at, level, source, event, message, user_id, detail').order('id', { ascending: false }).limit(PAGE);
  if (level !== 'all') query = query.eq('level', level);
  if (source !== 'all') query = query.eq('source', source);
  if (person !== 'all') query = query.eq('user_id', person);
  // % and _ mean something in a search, so they are looked for as they are.
  if (words) query = query.ilike('message', `%${words.replace(/[\\%_]/g, '\\$&')}%`);
  if (before) query = query.lt('id', before);
  const { data, error } = await query;
  if (error) throw error;
  return data as Log[];
}

async function fetchSummary(): Promise<Summary> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  if (!supabase) {
    const logs = sampleLogs().filter((l) => l.at >= since);
    return { errors: logs.filter((l) => l.level === 'error').length, signIns: logs.filter((l) => l.event === 'account.sign_in_failed').length, daily: logs.find((l) => l.event === 'daily.finished') ?? null };
  }
  const count = () => supabase!.from('app_logs').select('id', { count: 'exact', head: true }).gte('at', since);
  const [errors, signIns, daily] = await Promise.all([
    count().eq('level', 'error'),
    count().eq('event', 'account.sign_in_failed'),
    supabase.from('app_logs').select('at, level').eq('event', 'daily.finished').order('id', { ascending: false }).limit(1),
  ]);
  const failed = errors.error ?? signIns.error ?? daily.error;
  if (failed) throw failed;
  return { errors: errors.count ?? 0, signIns: signIns.count ?? 0, daily: (daily.data?.[0] as Summary['daily']) ?? null };
}

async function fetchPeople(): Promise<Record<string, string>> {
  if (!supabase) return Object.fromEntries(sampleUsers().map((u) => [u.id, u.name]));
  const { data, error } = await supabase.rpc('admin_people');
  if (error) throw error;
  return Object.fromEntries((data as { id: string; name: string }[]).map((p) => [p.id, p.name]));
}

// ---------------------------------------------------------------------------------------------
// Users

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  /** Whether they have confirmed their email. Until then they can't sign in. */
  confirmed: boolean;
  admin: boolean;
  joined: string;
  last_sign_in: string | null;
  last_active: string | null;
  banks: number;
  /** Banks that want them to sign in again. */
  banks_waiting: number;
  last_synced: string | null;
  /** In the last 7 days. */
  errors: number;
};

/** Everyone with an account, whoever was here last first. */
export function useUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchUsers().then(
      (next) => {
        if (cancelled) return;
        setUsers(next);
        setError(null);
        setBusy(false);
      },
      (e: { code?: string }) => {
        if (cancelled) return;
        // PGRST202: the database has no such function.
        setError(e.code === 'PGRST202' ? 'The list of users needs a database update first. Run the admin_users migration in Supabase, then refresh.' : 'We could not load the users. Try again in a few minutes.');
        setBusy(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [round]);

  return {
    users,
    error,
    busy,
    refresh: () => {
      setBusy(true);
      setRound((r) => r + 1);
    },
  };
}

async function fetchUsers(): Promise<AdminUser[]> {
  if (!supabase) return sampleUsers();
  const { data, error } = await supabase.rpc('admin_users');
  if (error) throw error;
  return data as AdminUser[];
}

/** How many of someone's latest lines are shown with their details. */
const RECENT = 15;

/** The latest things one person did. Null while loading. */
export function useActivity(person: string) {
  const [found, setFound] = useState<{ logs: Log[]; failed: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchLogs({ ...ALL_LOGS, person }).then(
      (logs) => {
        if (!cancelled) setFound({ logs: logs.slice(0, RECENT), failed: false });
      },
      () => {
        if (!cancelled) setFound({ logs: [], failed: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [person]);
  return found;
}

export const lastActive = (user: AdminUser) => (user.last_active ? timeAgo(user.last_active) : user.confirmed ? 'Never' : 'Email not confirmed');
export const banksOf = (user: AdminUser) => (user.banks ? `${user.banks}${user.banks_waiting ? `, ${user.banks_waiting} to reconnect` : ''}` : 'None');

/** What is known about someone's account. */
export function userFacts(user: AdminUser): [string, string][] {
  const day = (iso: string) => fullDate(isoDate(new Date(iso)));
  return [
    ['Email', user.confirmed ? user.email : `${user.email}, not confirmed`],
    ['Joined', day(user.joined)],
    ['Last signed in', user.last_sign_in ? `${day(user.last_sign_in)}, ${clock(user.last_sign_in)}` : 'Never'],
    ['Last active', lastActive(user)],
    ['Linked banks', banksOf(user)],
    ['Banks last synced', user.last_synced ? timeAgo(user.last_synced) : 'Never'],
    ['Errors, last 7 days', String(user.errors)],
  ];
}

// ---------------------------------------------------------------------------------------------
// Wording

/** "3:07:45 PM" */
export function clock(iso: string) {
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getHours() % 12 || 12}:${two(d.getMinutes())}:${two(d.getSeconds())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}

/** The lines under the day they happened on, where you are. */
export function byDate(logs: Log[], now = new Date()) {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days: { day: string; logs: Log[] }[] = [];
  for (const log of logs) {
    const day = dayHeading(Math.round((midnight(now) - midnight(new Date(log.at))) / 86_400_000), now);
    if (days.at(-1)?.day === day) days.at(-1)!.logs.push(log);
    else days.push({ day, logs: [log] });
  }
  return days;
}

const DETAILS: Record<string, string> = {
  status: 'HTTP status',
  code: 'Error code',
  plaid_code: 'Plaid error',
  plaid_type: 'Plaid error type',
  plaid_request: 'Plaid request ID',
  ms: 'Took',
  path: 'Address',
  platform: 'Sent from',
};

/** Everything known about a line, for its details. The stack trace is kept apart because it is long. */
export function factsOf(log: Log, name: string) {
  const { stack, ...detail } = log.detail;
  const facts = [
    ['When', `${fullDate(isoDate(new Date(log.at)))}, ${clock(log.at)}`],
    ['Who', name],
    ['Where', SOURCES[log.source]],
    ['Event', log.event],
    ...Object.entries(detail).map(([key, value]) => [DETAILS[key] ?? key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' '), key === 'ms' ? `${(Number(value) / 1000).toFixed(1)} s` : String(value)]),
  ];
  return { facts: facts as [string, string][], stack: stack ? String(stack) : null };
}

/** One line as text, for pasting into a bug report. */
export function asText(log: Log, name: string) {
  const { facts, stack } = factsOf(log, name);
  return [`${LEVELS[log.level].name}: ${log.message}`, ...facts.map(([label, value]) => `${label}: ${value}`), ...(stack ? [stack] : [])].join('\n');
}

// ---------------------------------------------------------------------------------------------
// Shown when the app runs without a backend configured

function sampleUsers(): AdminUser[] {
  const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  return [
    { id: 'kay', name: 'Kay Sample', email: 'kay@example.com', confirmed: true, admin: true, joined: ago(120_000), last_sign_in: ago(3), last_active: ago(3), banks: 3, banks_waiting: 1, last_synced: ago(2), errors: 2 },
    { id: 'sam', name: 'Sam Sample', email: 'sam@example.com', confirmed: true, admin: false, joined: ago(60_000), last_sign_in: ago(9000), last_active: ago(30), banks: 2, banks_waiting: 0, last_synced: ago(410), errors: 0 },
    { id: 'lee', name: 'Lee Sample', email: 'lee@example.com', confirmed: false, admin: false, joined: ago(2900), last_sign_in: null, last_active: null, banks: 0, banks_waiting: 0, last_synced: null, errors: 0 },
  ];
}

function sampleLogs(): Log[] {
  const now = Date.now();
  const lines: [minutes: number, level: Level, source: Source, event: string, message: string, user: string | null, detail: Log['detail']][] = [
    [2, 'info', 'bank', 'bank.synced', 'Banks synced', 'kay', { banks: 3, changes: 4, ms: 3120 }],
    [3, 'info', 'account', 'account.sign_in', 'Signed in', 'kay', { platform: 'web' }],
    [6, 'error', 'account', 'account.reset_email_failed', 'Could not send a password reset email: HTTP 504', null, { status: 504, platform: 'web' }],
    [9, 'warn', 'account', 'account.sign_in_failed', 'Could not sign in: Invalid login credentials', null, { status: 400, code: 'invalid_credentials', platform: 'android' }],
    [30, 'info', 'app', 'app.opened', 'Opened the app', 'sam', { platform: 'android' }],
    [95, 'info', 'bank', 'bank.webhook', 'Plaid sent an update: SYNC_UPDATES_AVAILABLE', 'kay', { type: 'TRANSACTIONS', code: 'SYNC_UPDATES_AVAILABLE' }],
    [140, 'error', 'app', 'app.crashed', "Something broke: Cannot read properties of undefined (reading 'name')", 'kay', { name: 'TypeError', platform: 'web', stack: 'TypeError: Cannot read properties of undefined\n    at Row (entry.js:1:2044)\n    at renderWithHooks (entry.js:1:9120)' }],
    [410, 'info', 'daily', 'daily.finished', 'Daily sync finished', null, { people: 2, failed: 0, ms: 8450 }],
    [411, 'warn', 'bank', 'bank.sign_in_needed', 'A bank wants its owner to sign in again: ITEM_LOGIN_REQUIRED', 'kay', { status: 400, plaid_code: 'ITEM_LOGIN_REQUIRED', plaid_type: 'ITEM_ERROR' }],
    [1500, 'error', 'server', 'server.failed', '/api/plaid/link-token failed: INVALID_FIELD, webhook must be a valid URL', 'kay', { path: '/api/plaid/link-token', status: 400, plaid_code: 'INVALID_FIELD' }],
    [1850, 'info', 'daily', 'daily.finished', 'Daily sync finished', null, { people: 2, failed: 0, ms: 7910 }],
  ];
  return lines.map(([minutes, level, source, event, message, user_id, detail], i) => ({ id: lines.length - i, at: new Date(now - minutes * 60_000).toISOString(), level, source, event, message, user_id, detail }));
}
