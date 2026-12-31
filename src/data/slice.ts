import { addMonths, isoDate } from '@/lib/format';

import { categories, isSpending, partsOf, type CategoryId, type IconName, type Split, type Transaction } from './types';

/** One part of your money to look at on its own: a category, all spending except bills, or a tag. */
export type Slice = {
  title: string;
  icon: IconName;
  /** The category's own color, when it is one. */
  color?: string;
  category?: CategoryId;
  counts: (part: Split, t: Transaction) => boolean;
  /** How much of a transaction belongs here. */
  part: (t: Transaction) => number;
};

/** How many months are shown for one, this month included. */
export const SLICE_MONTHS = 6;
export const SORTS = ['Newest', 'Oldest', 'Largest', 'Smallest'] as const;
export type Sort = (typeof SORTS)[number];

/** `id` is a category, `spending` (all spending except bills) or `tag` (with a `name`). */
export function describeSlice(id: string, name?: string): Slice {
  const slice = describe(id, name);
  return { ...slice, part: (t) => partsOf(t).reduce((sum, p) => sum + (slice.counts(p, t) ? p.amount : 0), 0) };
}

function describe(id: string, name?: string): Omit<Slice, 'part'> {
  if (id === 'spending') {
    return { title: 'Spending', icon: 'wallet-outline', counts: (p) => isSpending(p.category) && p.category !== 'bills' };
  }
  if (id === 'tag' && name) {
    return { title: `#${name}`, icon: 'pricetag-outline', counts: (p, t) => isSpending(p.category) && t.tags.includes(name) };
  }
  const category = id in categories ? categories[id as keyof typeof categories] : categories.other;
  return { title: category.name, icon: category.icon, color: category.color, category: category.id, counts: (p) => p.category === category.id };
}

/** The last six months of a slice, oldest first. Ignored transactions are listed but add nothing. */
export function sliceMonths(slice: Slice, transactions: Transaction[], now = new Date()) {
  const relevant = transactions.filter((t) => partsOf(t).some((p) => slice.counts(p, t)) || (t.ignore === 'all' && slice.counts(t, t)));
  return Array.from({ length: SLICE_MONTHS }, (_, i) => {
    const start = addMonths(now, i - (SLICE_MONTHS - 1));
    const from = isoDate(start);
    const to = isoDate(addMonths(start, 1));
    const items = relevant.filter((t) => t.date >= from && t.date < to);
    return { start, items, total: items.reduce((sum, t) => sum + slice.part(t), 0) };
  });
}

export function sortSlice(slice: Slice, items: Transaction[], sort: Sort) {
  return [...items].sort((a, b) => {
    if (sort === 'Oldest') return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    if (sort === 'Largest') return Math.abs(slice.part(b)) - Math.abs(slice.part(a));
    if (sort === 'Smallest') return Math.abs(slice.part(a)) - Math.abs(slice.part(b));
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });
}

/** Spending by category from one day up to, but not including, another. Days are YYYY-MM-DD. */
export function spentBetween(transactions: Transaction[], from: string, to: string) {
  const spent = new Map<CategoryId, number>();
  for (const t of transactions) {
    if (t.date < from || t.date >= to) continue;
    for (const p of partsOf(t)) if (isSpending(p.category)) spent.set(p.category, (spent.get(p.category) ?? 0) + p.amount);
  }
  return spent;
}
