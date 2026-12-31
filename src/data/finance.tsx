import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { failure } from '@/lib/haptics';
import { openPlaidLink } from '@/lib/plaid-link';
import { supabase } from '@/lib/supabase';

import { compute, type Finance } from './compute';
import * as mock from './mock';
import { describeNew } from './news';
import { scopeRows, type Household } from './scope';
import type { CategoryId, CategoryRow, Rows, Rule, Scope, Split, TransactionPatch, Visibility } from './types';

export { PERIODS, RANGES, type Period, type Range } from './compute';

type Notice = { id: number; text: string; retry?: () => void };

type FinanceState = Finance & {
  household: Household;
  setScope: (scope: Scope) => void;
  /** Creates a single-use code your partner enters to join your household. */
  createInvite: () => Promise<string>;
  acceptInvite: (code: string) => Promise<void>;
  leaveHousehold: () => Promise<void>;
  /** Marks one of your accounts joint, changes what your partner sees, or marks it a copy of theirs. */
  updateAccount: (id: string, change: Partial<{ joint: boolean; visibility: Visibility; duplicate_of: string | null }>) => Promise<void>;
  /** `sample` means no backend is configured. `empty` means signed in with nothing linked yet. */
  status: 'sample' | 'loading' | 'empty' | 'ready';
  busy: boolean;
  /** True while bank data is being brought up to date. */
  syncing: boolean;
  error: string | null;
  /** A short message about something that just happened. */
  notice: Notice | null;
  dismissNotice: () => void;
  connectBank: () => Promise<void>;
  /** Opens Plaid Link for a bank that wants you to sign in again. */
  reconnect: (itemId: string) => Promise<void>;
  removeInstitution: (itemId: string) => Promise<void>;
  refresh: () => Promise<void>;
  updateTransaction: (id: string, patch: TransactionPatch) => Promise<void>;
  /** Replaces a transaction's split. An empty list removes it. */
  setSplits: (id: string, splits: Split[]) => Promise<void>;
  addRule: (rule: Omit<Rule, 'id'>) => Promise<void>;
  updateRule: (id: string, rule: Omit<Rule, 'id'>) => Promise<void>;
  deleteRule: (id: string) => Promise<void>;
  /** Adds or changes one of your categories, or overrides a built-in one (rename, recolor, hide). */
  saveCategory: (category: CategoryRow) => Promise<void>;
  /** Sets a category's monthly budget. Null removes it. */
  setBudget: (category: CategoryId, limit: number | null) => Promise<void>;
};

// ---------------------------------------------------------------------------------------------
// Loading and saving

const NO_ROWS: Rows = { accounts: [], transactions: [], recurring: [], snapshots: [], items: [], edits: [], splits: [], rules: [], budgets: [], categories: [], members: [] };

async function fetchRows(): Promise<Rows> {
  const db = supabase!;
  /** Reads a whole table. The API returns at most 1,000 rows per request. */
  const all = async <T,>(table: string, columns: string, order: [string, boolean][]) => {
    const out: T[] = [];
    for (let from = 0; from < 50_000; from += 1000) {
      let query = db.from(table).select(columns);
      for (const [column, ascending] of order) query = query.order(column, { ascending });
      const { data, error } = await query.range(from, from + 999);
      if (error) throw error;
      out.push(...(data as T[]));
      if (data.length < 1000) break;
    }
    return out;
  };
  type R = Rows;
  const [accounts, transactions, recurring, snapshots, items, edits, splits, rules, budgets, categories] = await Promise.all([
    // Every column, so the app keeps working whether or not the newest migration has been run yet.
    all<R['accounts'][number]>('accounts', '*', [['name', true], ['id', true]]),
    all<R['transactions'][number]>('transactions', 'id, account_id, merchant, original_name, logo_url, amount, date, category, pending, source', [['date', false], ['id', true]]),
    all<R['recurring'][number]>('recurring', 'id, item_id, name, amount, next_date, frequency, kind, category, approximate, transaction_ids', [['name', true], ['id', true]]),
    all<R['snapshots'][number]>('net_worth_snapshots', '*', [['day', true]]),
    all<R['items'][number]>('plaid_items', 'item_id, user_id, institution_name, login_required, last_synced_at', [['item_id', true]]),
    all<R['edits'][number]>('transaction_edits', 'transaction_id, name, category, note, tags, ignore, recurring, reviewed', [['transaction_id', true]]),
    all<R['splits'][number]>('transaction_splits', 'id, transaction_id, category, amount', [['id', true]]),
    all<R['rules'][number]>('rules', 'id, match, rename, category, ignore', [['created_at', false], ['id', true]]),
    all<R['budgets'][number]>('budgets', 'category, amount', [['category', true]]),
    all<R['categories'][number]>('categories', 'id, name, color, icon, kind, hidden, sort', [['sort', true], ['id', true]]),
  ]);
  // Before the household migration there is no members table: you share with no one.
  const members = await all<R['members'][number]>('household_members', 'user_id, display_name, color', [['joined_at', true]]).catch(() => []);
  return { accounts, transactions, recurring, snapshots, items, edits, splits, rules, budgets, categories, members };
}

/** Random version 4 UUID, so new rows can be shown before the database confirms them. */
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

type Write = () => PromiseLike<{ error: { message: string } | null }>;
type Change = (rows: Rows) => Rows;

const FinanceContext = createContext<FinanceState | null>(null);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { enabled, session } = useAuth();
  const userId = session?.user.id ?? null;
  // Rows are tagged with their owner so one user's data is never shown after another signs in.
  const [loaded, setLoaded] = useState<{ userId: string; rows: Rows } | null>(null);
  // Changes shown before the database has confirmed them, oldest first. One that fails is simply taken out again.
  const [unsaved, setUnsaved] = useState<Change[]>([]);
  // Without a backend, edits change the sample data in memory only.
  const [sample, setSample] = useState<Rows>(() => mock.sampleRows());
  const stored = userId && loaded?.userId === userId ? loaded.rows : null;
  const rows = !enabled ? sample : stored && unsaved.reduce((r, change) => change(r), stored);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const syncedFor = useRef<string | null>(null);
  // Starts on Together; with no partner there is only your own view anyway.
  const [scope, setScope] = useState<Scope>('together');

  const load = async () => {
    const next = await fetchRows();
    if (userId) setLoaded({ userId, rows: next });
    return next;
  };

  /** Runs an action with the busy flag set, turning a failure into a visible message. `problem` is what to say when the cause means nothing to the user. */
  const run = async (problem: string, action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e, problem));
    } finally {
      setBusy(false);
    }
  };

  const notify = (text: string, retry?: () => void) => setNotice((last) => ({ id: (last?.id ?? 0) + 1, text, retry }));

  /** Shows a change straight away, then saves it. If saving fails, the change is undone and can be tried again. */
  const save = async (what: string, change: Change, write: Write) => {
    if (!enabled) return setSample(change);
    if (!userId) return;
    setUnsaved((list) => [...list, change]);
    const failed = await Promise.resolve(write()).then(
      (result) => result.error !== null,
      () => true,
    );
    setUnsaved((list) => list.filter((c) => c !== change));
    if (!failed) {
      setLoaded((current) => (current?.userId === userId ? { userId, rows: change(current.rows) } : current));
      return;
    }
    failure();
    notify(`Couldn't save. ${what} put back.`, () => save(what, change, write));
    // Part of the change may have gone through, so read back what is really stored.
    await load().catch(() => {});
  };

  const syncAndLoad = async () => {
    setSyncing(true);
    try {
      await api('plaid/sync');
      return await load();
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      try {
        const first = await fetchRows();
        if (cancelled) return;
        setLoaded({ userId, rows: first });
        setError(null);
        // Stored data shows straight away; one sync per sign-in then brings it up to date.
        if (first.accounts.length && syncedFor.current !== userId) {
          syncedFor.current = userId;
          setSyncing(true);
          await api('plaid/sync');
          const fresh = await fetchRows();
          if (cancelled) return;
          setLoaded({ userId, rows: fresh });
          const news = describeNew(first.transactions, fresh.transactions);
          if (news) setNotice((last) => ({ id: (last?.id ?? 0) + 1, text: news }));
        }
      } catch (e) {
        if (!cancelled) {
          setLoaded((current) => (current?.userId === userId ? current : { userId, rows: NO_ROWS }));
          setError(friendlyError(e, 'We could not bring your accounts up to date. Try again in a few minutes.'));
        }
      } finally {
        if (!cancelled) setSyncing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const metadata = session?.user.user_metadata as { full_name?: string } | undefined;
  const email = session?.user.email ?? '';
  const fullName = metadata?.full_name?.trim() || email.split('@')[0] || 'You';
  const scoped = scopeRows(enabled ? (rows ?? NO_ROWS) : sample, userId, scope);
  const finance = enabled ? compute(scoped.rows, { firstName: fullName.split(' ')[0], fullName, email }, userId) : compute(scoped.rows, mock.user);
  const db = supabase!;

  const value: FinanceState = {
    ...finance,
    household: scoped.household,
    setScope,
    createInvite: async () => {
      const { data, error: failed } = await db.rpc('create_household_invite', { my_name: fullName });
      if (failed) throw failed;
      await load();
      return data as string;
    },
    acceptInvite: (code) =>
      run('We could not join that household. Try again in a few minutes.', async () => {
        const { error: failed } = await db.rpc('accept_household_invite', { invite_code: code, my_name: fullName });
        if (failed) throw failed;
        await load();
        setScope('together');
      }),
    leaveHousehold: () =>
      run('We could not stop sharing. Try again in a few minutes.', async () => {
        const { error: failed } = await db.rpc('leave_household');
        if (failed) throw failed;
        await load();
        setScope('me');
      }),
    updateAccount: (id, change) =>
      save(
        'Account',
        (r) => ({ ...r, accounts: r.accounts.map((a) => (a.id === id ? { ...a, ...change } : a)) }),
        () => db.from('accounts').update(change).eq('id', id),
      ),
    status: !enabled ? 'sample' : rows === null ? 'loading' : rows.accounts.length ? 'ready' : 'empty',
    busy,
    syncing,
    error,
    notice,
    dismissNotice: () => setNotice(null),
    connectBank: () =>
      run('We could not connect your bank. Try again in a few minutes.', async () => {
        const { linkToken } = await api<{ linkToken: string }>('plaid/link-token', { platform: process.env.EXPO_OS });
        const linked = await openPlaidLink(linkToken);
        if (!linked) return;
        await api('plaid/exchange', linked);
        let next = await load();
        // A new connection's transactions can take a few seconds to become available.
        for (let i = 0; i < 5 && next.transactions.length === 0; i++) {
          await wait(4000);
          next = await syncAndLoad();
        }
      }),
    reconnect: (itemId) =>
      run('We could not reconnect your bank. Try again in a few minutes.', async () => {
        const { linkToken } = await api<{ linkToken: string }>('plaid/link-token', { platform: process.env.EXPO_OS, itemId });
        // Update mode keeps the same access token, so there is nothing to exchange afterwards.
        if (await openPlaidLink(linkToken)) await syncAndLoad();
      }),
    removeInstitution: (itemId) =>
      run('We could not remove that bank. Try again in a few minutes.', async () => {
        await api('plaid/remove-item', { itemId });
        await load();
      }),
    refresh: () =>
      run('We could not bring your accounts up to date. Try again in a few minutes.', async () => {
        const before = stored?.transactions ?? [];
        const after = await syncAndLoad();
        notify(describeNew(before, after.transactions) ?? 'Up to date. Nothing new.');
      }),
    updateTransaction: (id, patch) => {
      const current = rows?.edits.find((e) => e.transaction_id === id) ?? {
        transaction_id: id,
        name: null,
        category: null,
        note: null,
        tags: [],
        ignore: null,
        recurring: null,
        reviewed: false,
      };
      const next = { ...current, ...patch };
      return save(
        patch.name !== undefined ? 'Name' : patch.category !== undefined ? 'Category' : 'Transaction',
        (r) => ({ ...r, edits: [...r.edits.filter((e) => e.transaction_id !== id), next] }),
        () => db.from('transaction_edits').upsert({ ...next, updated_at: new Date().toISOString() }),
      );
    },
    setSplits: (id, splits) => {
      const parts = splits.map((s) => ({ id: uuid(), transaction_id: id, category: s.category, amount: s.amount }));
      return save(
        'Split',
        (r) => ({ ...r, splits: [...r.splits.filter((s) => s.transaction_id !== id), ...parts] }),
        async () => {
          const removed = await db.from('transaction_splits').delete().eq('transaction_id', id);
          if (removed.error || !parts.length) return removed;
          return db.from('transaction_splits').insert(parts);
        },
      );
    },
    addRule: (rule) => {
      const row = { id: uuid(), ...rule };
      return save(
        'Rules',
        (r) => ({ ...r, rules: [row, ...r.rules.filter((rule) => rule.id !== row.id)] }),
        () => db.from('rules').insert(row),
      );
    },
    updateRule: (id, rule) =>
      save(
        'Rules',
        (r) => ({ ...r, rules: r.rules.map((existing) => (existing.id === id ? { ...existing, ...rule } : existing)) }),
        () => db.from('rules').update(rule).eq('id', id),
      ),
    deleteRule: (id) =>
      save(
        'Rules',
        (r) => ({ ...r, rules: r.rules.filter((rule) => rule.id !== id) }),
        () => db.from('rules').delete().eq('id', id),
      ),
    saveCategory: (category) =>
      save(
        'Category',
        (r) => ({ ...r, categories: [...r.categories.filter((c) => c.id !== category.id), category] }),
        () => db.from('categories').upsert(category),
      ),
    setBudget: (category, limit) =>
      save(
        'Budget',
        (r) => ({
          ...r,
          budgets: [...r.budgets.filter((b) => b.category !== category), ...(limit === null ? [] : [{ category, amount: limit }])],
        }),
        () => (limit === null ? db.from('budgets').delete().eq('category', category) : db.from('budgets').upsert({ category, amount: limit })),
      ),
  };

  return <FinanceContext value={value}>{children}</FinanceContext>;
}

export function useFinance() {
  const finance = use(FinanceContext);
  if (!finance) throw new Error('useFinance must be used inside FinanceProvider');
  return finance;
}
