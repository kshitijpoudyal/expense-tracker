import { admin, check, type Req, type Res } from '../_lib/http';
import { deleteOldLogs, log, logFailure } from '../_lib/log';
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
  const started = Date.now();
  try {
    const items = check(await db.from('plaid_items').select('user_id')) as { user_id: string }[];
    const users = [...new Set(items.map((i) => i.user_id))];
    // One user's failure is logged and does not stop the others.
    const results = await Promise.allSettled(
      users.map((userId) =>
        syncUser(db, plaid(), userId).catch(async (e) => {
          await logFailure(db, e, { source: 'daily', event: 'daily.person_failed', what: "Someone's banks could not be synced", userId });
          throw e;
        }),
      ),
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    await deleteOldLogs(db);
    await log(db, {
      level: failed ? 'error' : 'info',
      source: 'daily',
      event: 'daily.finished',
      message: failed ? `Daily sync finished with problems for ${failed} of ${users.length}` : 'Daily sync finished',
      detail: { people: users.length, failed, ms: Date.now() - started },
    });
    res.status(failed ? 500 : 200).json({ users: users.length, failed });
  } catch (e) {
    await logFailure(db, e, { source: 'daily', event: 'daily.finished', what: 'Daily sync failed' });
    res.status(500).json({ error: 'Daily sync failed.' });
  }
}
