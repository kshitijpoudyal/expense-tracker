import { dayHeading, fullDate } from '@/lib/format';

import { categories, spendOf, type CategoryId, type Transaction } from './types';

export const STATUSES = ['all', 'pending', 'unreviewed', 'ignored'] as const;
export type Status = (typeof STATUSES)[number];
export const STATUS_LABELS: Record<Status, string> = { all: 'Any status', pending: 'Pending', unreviewed: 'Not reviewed', ignored: 'Ignored' };

export type Filters = { account: string; category: 'all' | CategoryId; tag: string; status: Status };
export const NO_FILTERS: Filters = { account: 'all', category: 'all', tag: 'all', status: 'all' };

export function matches(t: Transaction, query: string, f: Filters) {
  if (f.account !== 'all' && t.accountId !== f.account) return false;
  if (f.category !== 'all' && t.category !== f.category && !t.splits.some((s) => s.category === f.category)) return false;
  if (f.tag !== 'all' && !t.tags.includes(f.tag)) return false;
  if (f.status === 'pending' && !t.pending) return false;
  if (f.status === 'unreviewed' && t.reviewed) return false;
  if (f.status === 'ignored' && t.ignore === 'none') return false;
  if (!query) return true;
  const text = `${t.merchant}\n${t.description}\n${t.note}\n${t.tags.join(' ')}\n${categories[t.category].name}`.toLowerCase();
  return text.includes(query);
}

/** The list is flat so it can be recycled while scrolling: a heading for each day, then that day's rows. */
export type Item = { key: string; day: string; total: number } | { key: string; t: Transaction; first: boolean; last: boolean };

export function byDay(transactions: Transaction[]) {
  const items: Item[] = [];
  for (let i = 0; i < transactions.length; ) {
    const { date, daysAgo } = transactions[i];
    let end = i;
    while (end < transactions.length && transactions[end].date === date) end++;
    const day = transactions.slice(i, end);
    items.push({ key: date, day: daysAgo < 7 ? dayHeading(daysAgo) : fullDate(date), total: day.reduce((sum, t) => sum + spendOf(t), 0) });
    day.forEach((t, k) => items.push({ key: t.id, t, first: k === 0, last: k === day.length - 1 }));
    i = end;
  }
  return items;
}

/** The transactions whose bank name or statement text contains some words, the way a rule looks for them. */
export function containing(transactions: Transaction[], words: string) {
  const text = words.trim().toLowerCase();
  return text ? transactions.filter((t) => `${t.bankMerchant}\n${t.description}`.toLowerCase().includes(text)) : [];
}
