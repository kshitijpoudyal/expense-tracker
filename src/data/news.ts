import { money } from '@/lib/format';

import type { Rows } from './types';

/**
 * What a sync brought in, in a few words. A pending charge that posted comes back under a new id, so one
 * that replaces a pending charge from the same account and merchant doesn't count as new.
 */
export function describeNew(before: Rows['transactions'], after: Rows['transactions']) {
  if (!before.length) return null;
  const known = new Set(before.map((t) => t.id));
  const still = new Set(after.map((t) => t.id));
  const settled = before.filter((t) => t.pending && !still.has(t.id)).map((t) => `${t.account_id}|${t.merchant}`);
  const added = after.filter((t) => {
    if (known.has(t.id)) return false;
    const at = settled.indexOf(`${t.account_id}|${t.merchant}`);
    if (at < 0) return true;
    settled.splice(at, 1);
    return false;
  });
  if (!added.length) return null;
  if (added.length > 1) return `${added.length} new transactions`;
  return `New: ${added[0].merchant}, ${money(Math.abs(Number(added[0].amount)), { cents: true })}`;
}
