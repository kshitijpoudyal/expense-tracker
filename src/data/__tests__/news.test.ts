import { expect, test } from '@jest/globals';

import { describeNew } from '../news';
import type { Rows } from '../types';

type Row = Rows['transactions'][number];
const row = (id: string, change: Partial<Row> = {}): Row => ({
  id,
  account_id: 'a',
  merchant: 'Shell',
  original_name: null,
  logo_url: null,
  amount: 42,
  date: '2026-12-01',
  category: 'auto',
  pending: false,
  ...change,
});

test('names a single new transaction and counts several', () => {
  const before = [row('1')];
  expect(describeNew(before, [...before, row('2', { merchant: 'Whole Foods', amount: 31.2 })])).toBe('New: Whole Foods, $31.20');
  expect(describeNew(before, [...before, row('2'), row('3')])).toBe('2 new transactions');
});

test('says nothing when nothing is new, or when everything is because it is the first load', () => {
  expect(describeNew([row('1')], [row('1')])).toBeNull();
  expect(describeNew([], [row('1'), row('2')])).toBeNull();
});

test('a pending charge that posts under a new id is not new, even with a tip added', () => {
  const before = [row('1', { pending: true })];
  expect(describeNew(before, [row('2', { amount: 46.2 })])).toBeNull();
  expect(describeNew(before, [row('2', { amount: 46.2 }), row('3')])).toBe('New: Shell, $42.00');
});
