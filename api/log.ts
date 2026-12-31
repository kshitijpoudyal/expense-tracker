import { admin, allowAnyOrigin, type Req, type Res } from './_lib/http';
import { log, type Level, type Source } from './_lib/log';

const LEVELS: unknown[] = ['info', 'warn', 'error'];
const SOURCES: unknown[] = ['app', 'account'];
/** Lines accepted in a minute: from one signed-in person, and from everyone not signed in together. */
const PER_MINUTE = { person: 60, strangers: 30 };

/**
 * Takes one log line from the app. A failed sign-in or password reset happens before anyone is signed in, so
 * this can't require it. What a stranger can do is kept small: a few short lines a minute, marked as from the app.
 */
export default async function handler(req: Req, res: Res) {
  allowAnyOrigin(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const { level, source, event, message, detail } = body;
  if (!LEVELS.includes(level) || !SOURCES.includes(source) || typeof event !== 'string' || !/^[a-z_.]{3,60}$/.test(event) || typeof message !== 'string' || !message) {
    return res.status(400).json({ error: 'Not a log line.' });
  }

  try {
    const db = admin();
    const header = req.headers.authorization;
    const token = typeof header === 'string' && header.startsWith('Bearer ey') ? header.slice(7) : '';
    const userId = token ? ((await db.auth.getUser(token)).data.user?.id ?? null) : null;

    const recent = db
      .from('app_logs')
      .select('id', { count: 'exact', head: true })
      .in('source', SOURCES as string[])
      .gte('at', new Date(Date.now() - 60_000).toISOString());
    const { count, error } = await (userId ? recent.eq('user_id', userId) : recent.is('user_id', null));
    if (error || (count ?? 0) >= (userId ? PER_MINUTE.person : PER_MINUTE.strangers)) return res.status(204).end();

    await log(db, {
      level: level as Level,
      source: source as Source,
      event,
      message,
      userId,
      detail: detail && typeof detail === 'object' && !Array.isArray(detail) ? (detail as Record<string, unknown>) : {},
    });
  } catch (e) {
    console.error('Could not take a log line:', e instanceof Error ? e.message : e);
  }
  res.status(204).end();
}
