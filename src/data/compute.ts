import { addDays, addMonths, isoDate, monthShort, parseDate } from '@/lib/format';

import { classify } from './classify';
import {
  categories,
  categoryIds,
  isSpending,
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
  netWorthMonthChange: number;
  budgets: Budget[];
  rules: Rule[];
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
const AVATAR_COLORS = ['#1E8E6E', '#2F7BE5', '#E0393E', '#6A3FD1', '#2452A6', '#B81D24', '#7A2E9E', '#C2551B', '#111111'];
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

/** Rolls a predicted charge date forward until it is today or later. */
function nextDue(iso: string | null, frequency: string, today: Date) {
  if (!iso) return null;
  let date = parseDate(iso);
  for (let i = 0; date < today && i < 400; i++) {
    if (frequency === 'WEEKLY') date = addDays(date, 7);
    else if (frequency === 'BIWEEKLY') date = addDays(date, 14);
    else if (frequency === 'SEMI_MONTHLY') date = addDays(date, 15);
    else date = new Date(date.getFullYear(), date.getMonth() + (frequency === 'ANNUALLY' ? 12 : 1), date.getDate());
  }
  return daysBetween(today, date);
}

export function compute(rows: Rows, user: Finance['user']): Finance {
  const now = new Date();
  const today = startOfDay(now);
  const accountsById = new Map(rows.accounts.map((a) => [a.id, a]));
  const edits = new Map(rows.edits.map((e) => [e.transaction_id, e]));
  const splitsOf = new Map<string, Split[]>();
  for (const s of rows.splits) {
    splitsOf.set(s.transaction_id, [...(splitsOf.get(s.transaction_id) ?? []), { category: asCategory(s.category) ?? 'other', amount: Number(s.amount) }]);
  }
  const inStream = new Set(rows.recurring.flatMap((r) => r.transaction_ids ?? []));
  const corrected = classify(rows);
  const rules: Rule[] = rows.rules.map((r) => ({ ...r, category: asCategory(r.category) }));

  const transactions = rows.transactions.map((r): Transaction => {
    const stored = asCategory(r.category) ?? 'other';
    const text = `${r.merchant}\n${r.original_name ?? ''}`.toLowerCase();
    // Newer rules come first, so they win when several rules match.
    const matching = rules.filter((rule) => text.includes(rule.match.trim().toLowerCase()));
    const ruled = <K extends 'rename' | 'category' | 'ignore'>(key: K) => matching.find((rule) => rule[key] !== null)?.[key] ?? null;
    const edit = edits.get(r.id);
    // The bank's category, corrected for card payments and paychecks; your edits and rules still win.
    const base = corrected.get(r.id) ?? stored;
    const category = asCategory(edit?.category) ?? ruled('category') ?? base;
    const account = accountsById.get(r.account_id);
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
      accountId: r.account_id,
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
      income: total(inPeriod.filter((e) => e.category === 'income')),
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

  const sum = (kinds: Account['kind'][]) => rows.accounts.filter((a) => kinds.includes(a.kind)).reduce((t, a) => t + Number(a.balance), 0);
  const assets = sum(['checking', 'savings', 'investment']);
  const debt = sum(['credit', 'loan']);

  const snapshots = rows.snapshots.map((s) => ({ date: parseDate(s.day), value: Number(s.value) }));
  const netWorthRange = (range: Range) => {
    const values = snapshots.filter((s) => daysBetween(s.date, today) <= RANGE_DAYS[range]).map((s) => s.value);
    if (values.length === 0) values.push(assets - debt);
    // A line needs two points; a single reading is drawn flat.
    return values.length === 1 ? [values[0], values[0]] : values;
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
  const isTransferStream = (ids: string[]) => ids.length > 0 && ids.every((id) => byId.get(id)?.category === 'transfer');
  const streams = rows.recurring
    .filter((r) => r.kind !== 'income')
    .filter((r) => !isTransferStream(r.transaction_ids ?? []))
    .filter((r) => {
      const latest = latestOf(r.transaction_ids ?? []);
      return !latest || edits.get(latest.id)?.recurring !== false;
    })
    .map((r) => ({ id: r.id, name: r.name, amount: Number(r.amount), dueIn: nextDue(r.next_date, r.frequency, today), kind: r.kind as Recurring['kind'], category: asCategory(r.category) ?? 'other', approximate: r.approximate }));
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

  const synced = [...rows.items.map((i) => i.last_synced_at), ...rows.accounts.map((a) => a.updated_at)].filter((d) => d !== null).sort();

  return {
    user,
    accounts: rows.accounts.map((a) => ({ id: a.id, name: a.name, institution: a.institution, mask: a.mask, kind: a.kind, balance: Number(a.balance) })),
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
    netWorthMonthChange: monthAgo[monthAgo.length - 1] - monthAgo[0],
    budgets: rows.budgets
      .map((b) => ({ category: asCategory(b.category), limit: Number(b.amount) }))
      .filter((b): b is Budget => b.category !== null)
      .sort((a, b) => categoryIds.indexOf(a.category) - categoryIds.indexOf(b.category)),
    rules,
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
