import assert from 'node:assert/strict';
import { test } from 'node:test';

import { convert, parseCsv } from './rocket-money.mjs';

const HEADER =
  'Date,Original Date,Account Type,Account Name,Account Number,Institution Name,Name,Custom Name,Amount,Description,Category,Note,Ignored From,Tax Deductible,Transaction Tags';
const csv = (...lines) => [HEADER, ...lines].join('\n');

test('parses quoted fields, commas and doubled quotes', () => {
  const [row] = parseCsv(csv('2026-01-02,2026-01-02,Credit Card,Card,1234,Bank,"Joe\'s, ""Best"" Cafe",,12.5,desc,Dining & Drinks,,,,'));
  assert.equal(row.Name, 'Joe\'s, "Best" Cafe');
  assert.equal(row.Amount, '12.5');
});

test('maps categories, keeps your own, and stores income as a positive amount', () => {
  const d = convert(
    csv(
      '2026-01-02,2026-01-02,Cash,Checking,0203,Bank,Employer Payroll,,-3000,PAYROLL,Income,,,,',
      '2026-01-03,2026-01-03,Credit Card,Card,1234,Bank,Remitly,,200,REMITLY,Nepal Expense,for mom,,,Family',
      '2026-01-04,2026-01-04,Cash,Checking,0203,Bank,Brokerage,,500,TO BROKERAGE,Investment,,,,',
      '2026-01-05,2026-01-05,Cash,Checking,0203,Bank,Odd one,,10,X,Ignore,,,,',
    ),
    'user-1',
  );
  assert.deepEqual(
    d.transactions.map((t) => [t.category, t.amount]),
    [
      ['income', 3000],
      ['nepal-expense', 200],
      ['investment', 500],
      ['other', 10],
    ],
  );
  assert.deepEqual(
    d.categories.map((c) => [c.id, c.kind]),
    [
      ['investment', 'savings'],
      ['nepal-expense', 'spending'],
    ],
  );
  const note = d.edits.find((e) => e.note === 'for mom');
  assert.deepEqual(note.tags, ['Family']);
  assert.equal(d.edits.find((e) => e.transaction_id === d.transactions[3].id).ignore, 'all');
  assert.equal(d.accounts.length, 2);
});

test('gives identical rows their own stable ids, the same on every import', () => {
  const line = '2026-01-02,2026-01-02,Credit Card,Card,1234,Bank,Coffee,,4,COFFEE,Dining & Drinks,,,,';
  const a = convert(csv(line, line), 'user-1');
  const b = convert(csv(line, line), 'user-1');
  assert.equal(new Set(a.transactions.map((t) => t.id)).size, 2);
  assert.deepEqual(
    a.transactions.map((t) => t.id),
    b.transactions.map((t) => t.id),
  );
});

test('makes rules from consistent renames and your own categories', () => {
  const lines = [1, 2, 3].map((d) => `2026-01-0${d},2026-01-0${d},Credit Card,Card,1234,Bank,YOUTUBE PREMIUM,YouTube,14,YT,Streaming,,,,`);
  const [rule] = convert(csv(...lines), 'user-1').rules;
  assert.equal(rule.match, 'YOUTUBE PREMIUM');
  assert.equal(rule.rename, 'YouTube');
  assert.equal(rule.category, 'streaming');
});
