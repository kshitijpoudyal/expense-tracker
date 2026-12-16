import { describe, expect, it } from '@jest/globals';

import { scopeRows } from '../scope';
import type { Rows } from '../types';

const ME = 'u-me';
const HER = 'u-her';

const acct = (a: Partial<Rows['accounts'][number]> & { id: string; user_id: string }): Rows['accounts'][number] => ({
  item_id: `item-${a.user_id}`,
  name: 'Checking',
  institution: 'Chase',
  mask: '0000',
  kind: 'checking',
  balance: 100,
  updated_at: '2026-12-01',
  ...a,
});

const tx = (id: string, account_id: string): Rows['transactions'][number] => ({
  id,
  account_id,
  amount: 10,
  date: '2026-12-01',
  category: 'food',
  merchant: 'Shop',
  original_name: null,
  logo_url: null,
  pending: false,
});

function household(extra: Partial<Rows> = {}): Rows {
  return {
    accounts: [
      acct({ id: 'my-chk', user_id: ME, mask: '1111' }),
      acct({ id: 'her-chk', user_id: HER, mask: '2222', institution: 'SoFi' }),
      acct({ id: 'joint-mine', user_id: ME, mask: '9999', institution: 'Chase Bank', joint: true }),
      acct({ id: 'joint-hers', user_id: HER, mask: '9999', institution: 'Chase', joint: true }),
    ],
    transactions: [tx('t-me', 'my-chk'), tx('t-her', 'her-chk'), tx('t-joint', 'joint-mine'), tx('t-joint-copy', 'joint-hers')],
    recurring: [],
    snapshots: [
      { day: '2026-12-01', value: 1000, user_id: ME },
      { day: '2026-12-01', value: 500, user_id: HER },
    ],
    items: [
      { item_id: `item-${ME}`, user_id: ME, institution_name: 'Chase', login_required: false, last_synced_at: null },
      { item_id: `item-${HER}`, user_id: HER, institution_name: 'SoFi', login_required: false, last_synced_at: null },
    ],
    edits: [],
    splits: [],
    rules: [],
    budgets: [],
    categories: [],
    members: [
      { user_id: HER, display_name: 'Priya', color: '#E0393E' },
      { user_id: ME, display_name: 'Kay', color: '#111' },
    ],
    ...extra,
  } as Rows;
}

const ids = (r: { id: string }[]) => r.map((x) => x.id).sort();

describe('scopeRows', () => {
  it('shows everything shared when viewing together, and sums net worth of both', () => {
    const { rows, household: h } = scopeRows(household(), ME, 'together');
    expect(ids(rows.accounts)).toEqual(['her-chk', 'joint-hers', 'joint-mine', 'my-chk']);
    expect(rows.snapshots).toEqual([{ day: '2026-12-01', value: 1500 }]);
    expect(h.members.map((m) => m.name)).toEqual(['Kay', 'Priya']);
    expect(h.partner?.name).toBe('Priya');
  });

  it('shows my accounts plus joint ones in my view', () => {
    const { rows } = scopeRows(household(), ME, 'me');
    expect(ids(rows.accounts)).toEqual(['joint-hers', 'joint-mine', 'my-chk']);
    expect(ids(rows.transactions)).toEqual(['t-joint', 't-joint-copy', 't-me']);
    expect(rows.snapshots).toEqual([{ day: '2026-12-01', value: 1000 }]);
  });

  it("shows my partner's accounts plus joint ones in their view", () => {
    const { rows } = scopeRows(household(), ME, 'partner');
    expect(ids(rows.accounts)).toEqual(['her-chk', 'joint-hers', 'joint-mine']);
    expect(rows.snapshots).toEqual([{ day: '2026-12-01', value: 500 }]);
  });

  it('only lists bank connections I linked', () => {
    const { rows } = scopeRows(household(), ME, 'together');
    expect(rows.items.map((i) => i.item_id)).toEqual([`item-${ME}`]);
  });

  it('suggests counting a joint account linked by both of us once', () => {
    const { household: h } = scopeRows(household(), ME, 'together');
    expect(h.duplicates).toEqual([{ mine: 'joint-mine', theirs: 'joint-hers', name: 'Chase Bank Checking ··9999' }]);
  });

  it('drops my copy and its transactions once it is marked as a duplicate', () => {
    const base = household();
    const marked = household({ accounts: base.accounts.map((a) => (a.id === 'joint-mine' ? { ...a, duplicate_of: 'joint-hers' } : a)) });
    const { rows, household: h } = scopeRows(marked, ME, 'together');
    expect(ids(rows.accounts)).toEqual(['her-chk', 'joint-hers', 'my-chk']);
    expect(rows.transactions.map((t) => t.id)).not.toContain('t-joint');
    expect(h.duplicates).toEqual([]);
    expect(h.myAccounts.find((a) => a.id === 'joint-mine')?.duplicateOf).toBe('joint-hers');
  });

  it('falls back to a single view without a partner', () => {
    const solo = household({ members: [{ user_id: ME, display_name: 'Kay', color: '#111' }] });
    const { household: h } = scopeRows(solo, ME, 'together');
    expect(h.scope).toBe('me');
    expect(h.partner).toBeNull();
    expect(h.duplicates).toEqual([]);
  });
});
