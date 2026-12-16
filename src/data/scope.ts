import type { Owner, Rows, Scope, Visibility } from './types';

export type Member = { userId: string; name: string; color: string; isMe: boolean };

export type Household = {
  /** You first, then your partner. Just you when you share with no one. */
  members: Member[];
  partner: Member | null;
  scope: Scope;
  /** Your accounts that look like the same joint account your partner linked, so it can be counted once. */
  duplicates: { mine: string; theirs: string; name: string }[];
  /** Every bank account you linked, whatever the view, so you can say whose it is and who sees it. */
  myAccounts: { id: string; name: string; institution: string; mask: string; joint: boolean; visibility: Visibility; duplicateOf: string | null }[];
};

/** Whose an account is, seen from `me`. Accounts with no recorded linker (sample data) are yours. */
export function ownerOf(account: Rows['accounts'][number], me: string | null): Owner {
  if (account.joint) return 'joint';
  return !account.user_id || account.user_id === me ? 'me' : 'partner';
}

const firstWord = (s: string) => s.trim().toLowerCase().split(/\s+/)[0] ?? '';

/**
 * Narrows the household's rows to the selected view:
 * - Me: your accounts plus joint ones. Partner: theirs plus joint ones. Together: everything shared.
 * - A copy of a joint account that both of you linked is dropped, so it is counted once.
 * Transactions, bills and net worth history follow the accounts and people in view.
 */
export function scopeRows(rows: Rows, me: string | null, scope: Scope): { rows: Rows; household: Household } {
  const members: Member[] = rows.members
    .map((m) => ({ userId: m.user_id, name: m.display_name || (m.user_id === me ? 'You' : 'Partner'), color: m.color, isMe: m.user_id === me }))
    .sort((a, b) => Number(b.isMe) - Number(a.isMe));
  const partner = members.find((m) => !m.isMe) ?? null;
  // With no partner there is only one view.
  const view: Scope = partner ? scope : 'me';

  const counted = rows.accounts.filter((a) => !a.duplicate_of);
  const inView = (owner: Owner) => view === 'together' || owner === 'joint' || owner === view;
  const accounts = counted.filter((a) => inView(ownerOf(a, me)));
  const accountIds = new Set(accounts.map((a) => a.id));

  // People whose bills and net worth history are in view.
  const people = new Set(view === 'together' ? members.map((m) => m.userId) : view === 'me' ? [me] : [partner?.userId]);
  const personInView = (userId: string | undefined) => !userId || !partner || people.has(userId);
  const itemOwner = new Map(rows.items.map((i) => [i.item_id, i.user_id]));

  // Each person's daily net worth, added up for the people in view.
  const byDay = new Map<string, number>();
  for (const s of rows.snapshots) if (personInView(s.user_id)) byDay.set(s.day, (byDay.get(s.day) ?? 0) + Number(s.value));

  const duplicates: Household['duplicates'] = [];
  if (partner) {
    for (const mine of counted) {
      if ((mine.user_id && mine.user_id !== me) || mine.source === 'rocket_money' || !mine.mask) continue;
      const theirs = counted.find(
        (t) => t.user_id === partner.userId && t.source !== 'rocket_money' && t.mask === mine.mask && t.kind === mine.kind && firstWord(t.institution) === firstWord(mine.institution),
      );
      if (theirs) duplicates.push({ mine: mine.id, theirs: theirs.id, name: `${mine.institution} ${mine.name} ··${mine.mask}` });
    }
  }

  return {
    rows: {
      ...rows,
      accounts,
      transactions: rows.transactions.filter((t) => accountIds.has(t.account_id)),
      recurring: rows.recurring.filter((r) => personInView(r.item_id ? itemOwner.get(r.item_id) : undefined)),
      snapshots: [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, value]) => ({ day, value })),
      // Bank connections are managed by whoever linked them.
      items: rows.items.filter((i) => !i.user_id || i.user_id === me),
    },
    household: {
      members,
      partner,
      scope: view,
      duplicates: duplicates.filter((d) => !rows.accounts.some((a) => a.id === d.mine && a.duplicate_of)),
      myAccounts: rows.accounts
        .filter((a) => a.source !== 'rocket_money' && (!a.user_id || a.user_id === me))
        .map((a) => ({
          id: a.id,
          name: a.name,
          institution: a.institution,
          mask: a.mask,
          joint: !!a.joint,
          visibility: a.visibility ?? 'shared',
          duplicateOf: a.duplicate_of ?? null,
        })),
    },
  };
}
