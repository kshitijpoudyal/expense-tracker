import { addDays, addMonths, isoDate, monthShort, parseDate } from '@/lib/format';

import { classify } from './classify';
import { ownerOf } from './scope';
import {
  categories,
  categoryIds,
  isIncome,
  isSpending,
  setCategories,
  partsOf,
  signFor,
  type Account,
  type Budget,
  type Category,
  type CategoryId,
  type Recurring,
  type Rows,
  type Rule,
  type Split,
  type Transaction,
} from './types';

export const PERIODS = ['Week', 'Month', 'Quarter', 'Year'] as const;
export type Period = (typeof PERIODS)[number];
export const RANGES = ['1M', '3M', '6M', '1Y', 'All'] as const;
export type Range = (typeof RANGES)[number];

export type Bucket = {
  label: string;
  /** First day of the period, and the day after its last, as YYYY-MM-DD. */
  start: string;
  end: string;
  income: number;
  spend: number;
  /** The Bills & Utilities part of `spend`. */
  bills: number;
  byCategory: { category: Category; amount: number }[];
  byTag: { tag: string; amount: number }[];
};

export type Institution = { itemId: string; name: string; accounts: number; loginRequired: boolean };

export type Totals = {
  checking: number;
  savings: number;
  credit: number;
  investments: number;
  assets: number;
  debt: number;
  netWorth: number;
};

/** Everything the screens read. Built from sample data or from the signed-in user's bank data. */
export type Finance = {
  user: { firstName: string; fullName: string; email: string };
  accounts: Account[];
  totals: Totals;
  /** Newest first, with your edits and rules applied. */
  transactions: Transaction[];
  /** Bills and subscriptions, soonest first. */
  recurring: Recurring[];
  /** Days until the next expected paycheck, or null when no regular income is known. */
  nextPayday: number | null;
  currentIncome: number;
  currentSpend: number;
  expectedIncome: number;
  /** Income and spending per period, oldest first. */
  periods: Record<Period, Bucket[]>;
  lastMonthCumulative: number[];
  thisMonthCumulative: number[];
  netWorthRange: (range: Range) => number[];
  /** The day of each value in `netWorthRange`, as YYYY-MM-DD. */
  netWorthDays: (range: Range) => string[];
  netWorthMonthChange: number;
  budgets: Budget[];
  rules: Rule[];
  /**
   * The categories you can pick, and all of them with the hidden ones last. New lists whenever your data
   * changes: screens show these instead of the shared list in types.ts, whose changes React can't see.
   */
  categoryIds: CategoryId[];
  allCategoryIds: CategoryId[];
  /** Every tag in use, alphabetically. */
  tags: string[];
  /** Budget spending for a category in a month (0 is this month, -1 last month). */
  spentInMonth: (category: CategoryId, monthOffset: number) => number;
  institutions: Institution[];
  /** When the bank data was last refreshed, as an ISO timestamp. */
  lastSynced: string | null;
};

// ---------------------------------------------------------------------------------------------
// Turning stored rows into what the screens show

const RANGE_DAYS: Record<Range, number> = { '1M': 30, '3M': 90, '6M': 180, '1Y': 365, All: Infinity };
const BUCKETS: Record<Period, number> = { Week: 8, Month: 12, Quarter: 4, Year: 2 };
const AVATAR_COLORS = ['#1E8E6E', '#2F7BE5', '#E0393E', '#6A3FD1', '#2452A6', '#B81D24', '#7A2E9E', '#C2551B', '#5B6478'];
const DAY = 86_400_000;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysBetween = (from: Date, to: Date) => Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY);
const asCategory = (id: string | null | undefined): CategoryId | null => (id && id in categories ? (id as CategoryId) : null);
const total = (list: { amount: number }[]) => list.reduce((t, x) => t + x.amount, 0);

function periodLabel(period: Period, stepsBack: number, now: Date) {
  if (period === 'Week') {
    const d = addDays(now, -7 * stepsBack - now.getDay());
    return `${monthShort(d)} ${d.getDate()}`;
  }
  if (period === 'Month') return monthShort(addMonths(now, -stepsBack));
  if (period === 'Quarter') {
    const d = addMonths(now, -3 * stepsBack);
    return `Q${Math.floor(d.getMonth() / 3) + 1}`;
  }
  return String(now.getFullYear() - stepsBack);
}

function periodStart(period: Period, stepsBack: number, now: Date) {
  if (period === 'Week') return addDays(startOfDay(now), -now.getDay() - 7 * stepsBack);
  if (period === 'Month') return addMonths(now, -stepsBack);
  if (period === 'Quarter') return addMonths(new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1), -3 * stepsBack);
  return new Date(now.getFullYear() - stepsBack, 0, 1);
}

/** When something that was charged on a day is charged again. */
export function following(date: Date, frequency: string) {
  if (frequency === 'WEEKLY') return addDays(date, 7);
  if (frequency === 'BIWEEKLY') return addDays(date, 14);
  if (frequency === 'SEMI_MONTHLY') return addDays(date, 15);
  return new Date(date.getFullYear(), date.getMonth() + (frequency === 'ANNUALLY' ? 12 : 1), date.getDate());
}

/** Rolls a predicted charge date forward until it is today or later. */
function nextDue(iso: string | null, frequency: string, today: Date) {
  if (!iso) return null;
  let date = parseDate(iso);
  for (let i = 0; date < today && i < 400; i++) date = following(date, frequency);
  return daysBetween(today, date);
}

const IMPORTED = 'rocket_money';
const firstWord = (s: string) => s.trim().toLowerCase().split(/\s+/)[0] ?? '';

/**
 * Imported history (from a Rocket Money export) and live bank data cover the same accounts. An imported
 * account is matched to the linked account with the same institution, type and last four digits, and an
 * imported transaction that the bank also reports (same account and amount, within two days) gives way to
 * the bank's copy, which takes on the category, name, note and tags you had set in the import.
 */
function mergeImported(rows: Rows) {
  const linked = rows.accounts.filter((a) => a.source !== IMPORTED);
  const alias = new Map<string, string>();
  for (const a of rows.accounts) {
    if (a.source !== IMPORTED || !a.mask) continue;
    const match = linked.find((l) => l.mask === a.mask && l.kind === a.kind && firstWord(l.institution) === firstWord(a.institution));
    if (match) alias.set(a.id, match.id);
  }
  const accountOf = (id: string) => alias.get(id) ?? id;

  const flow = (t: Rows['transactions'][number]) => Math.round((isIncome(t.category) ? -Math.abs(Number(t.amount)) : Number(t.amount)) * 100);
  const day = (t: Rows['transactions'][number]) => Math.round(parseDate(t.date).getTime() / 86_400_000);
  const bank = new Map<string, { t: Rows['transactions'][number]; used: boolean }[]>();
  for (const t of rows.transactions) {
    if (t.source === IMPORTED) continue;
    const key = `${t.account_id}|${flow(t)}`;
    bank.set(key, [...(bank.get(key) ?? []), { t, used: false }]);
  }

  const edits = new Map(rows.edits.map((e) => [e.transaction_id, e]));
  const inherited = new Map<string, Rows['edits'][number]>();
  const kept = rows.transactions.filter((t) => {
    if (t.source !== IMPORTED || !alias.has(t.account_id)) return true;
    const candidates = (bank.get(`${accountOf(t.account_id)}|${flow(t)}`) ?? []).filter((c) => !c.used && Math.abs(day(c.t) - day(t)) <= 2);
    if (!candidates.length) return true;
    const match = candidates.reduce((best, c) => (Math.abs(day(c.t) - day(t)) < Math.abs(day(best.t) - day(t)) ? c : best));
    match.used = true;
    const edit = edits.get(t.id);
    inherited.set(match.t.id, {
      transaction_id: match.t.id,
      name: edit?.name ?? null,
      category: edit?.category ?? t.category,
      note: edit?.note ?? null,
      tags: edit?.tags ?? [],
      ignore: edit?.ignore ?? null,
      recurring: edit?.recurring ?? null,
      reviewed: edit?.reviewed ?? false,
    });
    return false;
  });
  return { kept, accountOf, inherited };
}

export function compute(rows: Rows, user: Finance['user'], me: string | null = null): Finance {
  setCategories(rows.categories);
  const now = new Date();
  const today = startOfDay(now);
  const accountsById = new Map(rows.accounts.map((a) => [a.id, a]));
  const edits = new Map(rows.edits.map((e) => [e.transaction_id, e]));
  const { kept, accountOf, inherited } = mergeImported(rows);
  // Accounts from an import have no live balance, so only linked accounts count toward balances.
  const linked = rows.accounts.filter((a) => a.source !== IMPORTED);
  const splitsOf = new Map<string, Split[]>();
  for (const s of rows.splits) {
    splitsOf.set(s.transaction_id, [...(splitsOf.get(s.transaction_id) ?? []), { category: asCategory(s.category) ?? 'other', amount: Number(s.amount) }]);
  }
  const inStream = new Set(rows.recurring.flatMap((r) => r.transaction_ids ?? []));
  const corrected = classify({ accounts: rows.accounts, transactions: kept });
  const rules: Rule[] = rows.rules.map((r) => ({ ...r, category: asCategory(r.category) }));

  const transactions = kept.map((r): Transaction => {
    const stored = asCategory(r.category) ?? 'other';
    const text = `${r.merchant}\n${r.original_name ?? ''}`.toLowerCase();
    // Newer rules come first, so they win when several rules match.
    const matching = rules.filter((rule) => text.includes(rule.match.trim().toLowerCase()));
    const ruled = <K extends 'rename' | 'category' | 'ignore'>(key: K) => matching.find((rule) => rule[key] !== null)?.[key] ?? null;
    // Your edit, or, for a bank transaction that replaced an imported one, what you had set in the import.
    const edit = edits.get(r.id) ?? inherited.get(r.id);
    // The bank's category, corrected for card payments and paychecks; your edits and rules still win.
    const base = corrected.get(r.id) ?? stored;
    const category = asCategory(edit?.category) ?? ruled('category') ?? base;
    const accountId = accountOf(r.account_id);
    const account = accountsById.get(accountId);
    return {
      id: r.id,
      merchant: edit?.name || ruled('rename') || r.merchant,
      bankMerchant: r.merchant,
      description: r.original_name || r.merchant,
      logoUrl: r.logo_url,
      amount: signFor(stored, category, Number(r.amount)),
      date: r.date,
      daysAgo: Math.max(daysBetween(parseDate(r.date), today), 0),
      category,
      accountId,
      account: account?.name ?? '',
      accountMask: account?.mask ?? '',
      institution: account?.institution ?? '',
      pending: r.pending,
      note: edit?.note ?? '',
      tags: edit?.tags ?? [],
      ignore: edit?.ignore ?? ruled('ignore') ?? 'none',
      recurring: edit?.recurring ?? inStream.has(r.id),
      reviewed: edit?.reviewed ?? false,
      splits: splitsOf.get(r.id) ?? [],
    };
  });

  // What the totals add up: one entry per transaction, or one per part of a split. Fully ignored ones are left out.
  const entries = transactions.flatMap((t) => {
    const date = parseDate(t.date);
    return partsOf(t).map((p) => ({ ...p, date, tags: t.tags, budget: t.ignore === 'none' }));
  });
  const between = (start: Date, end: Date) => entries.filter((e) => e.date >= start && e.date < end);

  const bucket = (label: string, start: Date, end: Date): Bucket => {
    const inPeriod = between(start, end);
    const spending = inPeriod.filter((e) => isSpending(e.category));
    const tagTotals = new Map<string, number>();
    for (const e of spending) for (const tag of e.tags) tagTotals.set(tag, (tagTotals.get(tag) ?? 0) + e.amount);
    return {
      label,
      start: isoDate(start),
      end: isoDate(end),
      income: total(inPeriod.filter((e) => isIncome(e.category))),
      spend: total(spending),
      bills: total(spending.filter((e) => e.category === 'bills')),
      byCategory: categoryIds
        .map((id) => ({ category: categories[id], amount: total(spending.filter((e) => e.category === id)) }))
        .filter((c) => c.amount > 0)
        .sort((a, b) => b.amount - a.amount),
      byTag: [...tagTotals]
        .map(([tag, amount]) => ({ tag, amount }))
        .filter((t) => t.amount > 0)
        .sort((a, b) => b.amount - a.amount),
    };
  };
  const periods = Object.fromEntries(
    PERIODS.map((period) => [
      period,
      Array.from({ length: BUCKETS[period] }, (_, i) => {
        const back = BUCKETS[period] - 1 - i;
        const end = back === 0 ? addDays(today, 1) : periodStart(period, back - 1, now);
        return bucket(periodLabel(period, back, now), periodStart(period, back, now), end);
      }),
    ]),
  ) as Record<Period, Bucket[]>;
  const months = periods.Month;
  const thisMonth = months[months.length - 1];

  const cumulative = (monthStart: Date, days: number) => {
    const daily = new Array<number>(days).fill(0);
    for (const e of between(monthStart, addMonths(monthStart, 1))) {
      const day = e.date.getDate() - 1;
      if (isSpending(e.category) && day < days) daily[day] += e.amount;
    }
    let running = 0;
    return daily.map((v) => (running += v));
  };
  const thisMonthCumulative = cumulative(addMonths(now, 0), now.getDate());
  const lastMonthCumulative = cumulative(addMonths(now, -1), new Date(now.getFullYear(), now.getMonth(), 0).getDate());
  // Keeps "this point last month" defined on the 31st after a 30-day month.
  while (lastMonthCumulative.length < thisMonthCumulative.length) lastMonthCumulative.push(lastMonthCumulative[lastMonthCumulative.length - 1] ?? 0);

  // The median of the last three full months with income, so one bonus or a three-paycheck month doesn't
  // inflate what a normal month is expected to bring in.
  const recentIncome = months.slice(0, -1).map((m) => m.income).filter((v) => v > 0).slice(-3).sort((a, b) => a - b);
  const typicalIncome = recentIncome.length ? recentIncome[Math.floor(recentIncome.length / 2)] : 0;

  const sum = (kinds: Account['kind'][]) => linked.filter((a) => kinds.includes(a.kind)).reduce((t, a) => t + Number(a.balance), 0);
  const assets = sum(['checking', 'savings', 'investment']);
  const debt = sum(['credit', 'loan']);

  const snapshots = rows.snapshots.map((s) => ({ date: parseDate(s.day), value: Number(s.value) }));
  const netWorthRange = (range: Range) => {
    const values = snapshots.filter((s) => daysBetween(s.date, today) <= RANGE_DAYS[range]).map((s) => s.value);
    if (values.length === 0) values.push(assets - debt);
    // A line needs two points; a single reading is drawn flat.
    return values.length === 1 ? [values[0], values[0]] : values;
  };
  const netWorthDays = (range: Range) => {
    const days = snapshots.filter((s) => daysBetween(s.date, today) <= RANGE_DAYS[range]).map((s) => isoDate(s.date));
    if (days.length === 0) days.push(isoDate(today));
    return days.length === 1 ? [days[0], days[0]] : days;
  };
  const monthAgo = netWorthRange('1M');

  // Bills and subscriptions: Plaid's recurring streams, minus any you switched off, plus any you marked yourself.
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const latestOf = (ids: string[]) =>
    ids
      .map((id) => byId.get(id))
      .filter((t) => t !== undefined)
      .sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  // Card payments are transfers, not bills: a stream whose charges are all transfers is left out.
  const isTransferStream = (ids: string[]) => ids.length > 0 && ids.every((id) => categories[byId.get(id)?.category ?? 'other'].kind === 'transfer');
  const streams = rows.recurring
    .filter((r) => r.kind !== 'income')
    .filter((r) => !isTransferStream(r.transaction_ids ?? []))
    .filter((r) => {
      const latest = latestOf(r.transaction_ids ?? []);
      return !latest || edits.get(latest.id)?.recurring !== false;
    })
    .map((r) => ({ id: r.id, name: r.name, amount: Number(r.amount), dueIn: nextDue(r.next_date, r.frequency, today), frequency: r.frequency, kind: r.kind as Recurring['kind'], category: asCategory(r.category) ?? 'other', approximate: r.approximate }));
  const marked = new Map<string, Transaction>();
  for (const t of transactions) {
    if (edits.get(t.id)?.recurring !== true || inStream.has(t.id)) continue;
    const seen = marked.get(t.merchant);
    if (!seen || seen.date < t.date) marked.set(t.merchant, t);
  }
  const yours = [...marked.values()].map((t) => ({
    id: `marked-${t.id}`,
    name: t.merchant,
    amount: Math.abs(t.amount),
    dueIn: nextDue(t.date, 'MONTHLY', today),
    frequency: 'MONTHLY',
    kind: (t.category === 'bills' ? 'bill' : 'subscription') as Recurring['kind'],
    category: t.category,
    approximate: false,
  }));
  const recurring = [...streams, ...yours]
    .filter((r) => r.dueIn !== null)
    .map((r, i): Recurring => ({ ...r, dueIn: r.dueIn!, color: AVATAR_COLORS[i % AVATAR_COLORS.length] }))
    .sort((a, b) => a.dueIn - b.dueIn);

  const paydays = rows.recurring
    .filter((r) => r.kind === 'income')
    .map((r) => nextDue(r.next_date, r.frequency, today))
    .filter((d) => d !== null);

  const synced = [...rows.items.map((i) => i.last_synced_at), ...linked.map((a) => a.updated_at)].filter((d) => d !== null).sort();

  return {
    user,
    accounts: linked.map((a) => ({
      id: a.id,
      name: a.name,
      institution: a.institution,
      mask: a.mask,
      kind: a.kind,
      balance: Number(a.balance),
      owner: ownerOf(a, me),
      visibility: a.visibility ?? 'shared',
      mine: !a.user_id || a.user_id === me,
    })),
    totals: {
      checking: sum(['checking']),
      savings: sum(['savings']),
      credit: sum(['credit']),
      investments: sum(['investment']),
      assets,
      debt,
      netWorth: assets - debt,
    },
    transactions,
    recurring,
    nextPayday: paydays.length ? Math.min(...paydays) : null,
    currentIncome: thisMonth.income,
    currentSpend: thisMonth.spend,
    expectedIncome: Math.max(typicalIncome, thisMonth.income, 1),
    periods,
    lastMonthCumulative,
    thisMonthCumulative,
    netWorthRange,
    netWorthDays,
    netWorthMonthChange: monthAgo[monthAgo.length - 1] - monthAgo[0],
    budgets: rows.budgets
      .map((b) => ({ category: asCategory(b.category), limit: Number(b.amount) }))
      .filter((b): b is Budget => b.category !== null)
      .sort((a, b) => categoryIds.indexOf(a.category) - categoryIds.indexOf(b.category)),
    rules,
    categoryIds: [...categoryIds],
    allCategoryIds: [...new Set([...categoryIds, ...Object.keys(categories)])],
    tags: [...new Set(rows.edits.flatMap((e) => e.tags ?? []))].sort((a, b) => a.localeCompare(b)),
    spentInMonth: (category, monthOffset) => {
      const start = addMonths(now, monthOffset);
      return total(between(start, addMonths(start, 1)).filter((e) => e.budget && e.category === category));
    },
    institutions: rows.items.map((item) => ({
      itemId: item.item_id,
      name: item.institution_name ?? rows.accounts.find((a) => a.item_id === item.item_id)?.institution ?? 'Bank',
      accounts: rows.accounts.filter((a) => a.item_id === item.item_id).length,
      loginRequired: item.login_required,
    })),
    lastSynced: synced[synced.length - 1] ?? null,
  };
}
