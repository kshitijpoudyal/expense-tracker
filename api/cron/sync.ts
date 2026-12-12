import { admin, check, type Req, type Res } from '../_lib/http';
import { plaid } from '../_lib/plaid';
import { syncUser } from '../_lib/sync';

export const config = { maxDuration: 300 };

/**
 * Runs once a day (see vercel.json): refreshes every linked bank and records each user's net worth, so
 * history fills in even on days nobody opens the app. Vercel sends CRON_SECRET as a bearer token; requests
 * without it are refused.
 */
export default async function cron(req: Req, res: Res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Not allowed.' });

  const db = admin();
  const items = check(await db.from('plaid_items').select('user_id')) as { user_id: string }[];
  const users = [...new Set(items.map((i) => i.user_id))];
  // One user's failure is logged and does not stop the others.
  const results = await Promise.allSettled(users.map((userId) => syncUser(db, plaid(), userId)));
  const failed = results.filter((r) => r.status === 'rejected');
  for (const r of failed) {
    const reason = (r as PromiseRejectedResult).reason;
    console.error((reason as { response?: { data?: unknown } })?.response?.data ?? (reason instanceof Error ? reason.message : reason));
  }
  res.status(failed.length ? 500 : 200).json({ users: users.length, failed: failed.length });
}
