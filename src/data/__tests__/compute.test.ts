import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';

import { compute } from '../compute';
import { classify } from '../classify';
import * as mock from '../mock';
import type { Rows } from '../types';

// Mid-month, so "this month" has room for transactions on either side of today.
const NOW = new Date(2026, 5, 20, 12);
const user = { firstName: 'Test', fullName: 'Test User', email: 'test@example.com' };

beforeAll(() => {
  jest.useFakeTimers({ now: NOW });
});
afterAll(() => {
  jest.useRealTimers();
});

const ACCOUNTS: Rows['accounts'] = [
  { id: 'chk', item_id: 'i1', name: 'Checking', institution: 'Bank', mask: '1111', kind: 'checking', balance: 5000, updated_at: '2026-06-20' },
  { id: 'card', item_id: 'i2', name: 'Card', institution: 'Issuer', mask: '2222', kind: 'credit', balance: 800, updated_at: '2026-06-20' },
  { id: 'sav', item_id: 'i1', name: 'Savings', institution: 'Bank', mask: '3333', kind: 'savings', balance: 10000, updated_at: '2026-06-20' },
];

let next = 0;
function tx(t: Partial<Rows['transactions'][number]> & { amount: number; date: string; category: string }): Rows['transactions'][number] {
  return { id: `t${next++}`, account_id: 'chk', merchant: 'Merchant', original_name: null, logo_url: null, pending: false, ...t };
}

function rows(transactions: Rows['transactions'], extra: Partial<Rows> = {}): Rows {
  const base: Rows = {
    accounts: ACCOUNTS,
    transactions,
    recurring: [],
    snapshots: [],
    items: [],
    edits: [],
    splits: [],
    rules: [],
    budgets: [],
    categories: [],
    members: [],
  };
  return { ...base, ...extra } as Rows;
}

const thisMonth = (f: ReturnType<typeof compute>) => f.periods.Month[f.periods.Month.length - 1];

describe('classify', () => {
  it('treats a card payment as a transfer on both sides', () => {
    const out = tx({ amount: 500, date: '2026-06-10', category: 'bills', merchant: 'AUTOMATIC PAYMENT - THANK' });
    const arrive = tx({ amount: -500, date: '2026-06-11', category: 'bills', account_id: 'card', merchant: 'Payment received' });
    const result = classify(rows([out, arrive]));
    expect(result.get(out.id)).toBe('transfer');
    expect(result.get(arrive.id)).toBe('transfer');
  });

  it('does not double count card purchases and the payment that pays them off', () => {
    const f = compute(
      rows([
        tx({ amount: 120, date: '2026-06-05', category: 'groceries', account_id: 'card' }),
        tx({ amount: 80, date: '2026-06-06', category: 'dining', account_id: 'card' }),
        tx({ amount: 200, date: '2026-06-15', category: 'bills', merchant: 'AUTOMATIC PAYMENT - THANK' }),
        tx({ amount: -200, date: '2026-06-16', category: 'other', account_id: 'card', merchant: 'AUTOPAY PAYMENT' }),
      ]),
      user,
    );
    expect(thisMonth(f).spend).toBe(200);
    expect(thisMonth(f).bills).toBe(0);
  });

  it('refiles a card payment whose other side is not linked', () => {
    const payment = tx({ amount: 300, date: '2026-06-02', category: 'bills', merchant: 'CHASE CREDIT CRD AUTOPAY' });
    expect(classify(rows([payment])).get(payment.id)).toBe('transfer');
  });

  it('counts a paycheck filed as a transfer as income', () => {
    const pay = tx({ amount: -2500, date: '2026-06-15', category: 'transfer', merchant: 'ACME PAYROLL PPD ID: 123' });
    const f = compute(rows([pay]), user);
    expect(classify(rows([pay])).get(pay.id)).toBe('income');
    expect(f.currentIncome).toBe(2500);
    expect(f.currentSpend).toBe(0);
  });

  it('never pairs a paycheck with an unrelated bill of the same amount', () => {
    const pay = tx({ amount: 1400, date: '2026-06-15', category: 'income', merchant: 'Employer' });
    const rent = tx({ amount: 1400, date: '2026-06-16', category: 'bills', account_id: 'sav', merchant: 'Landlord' });
    expect(classify(rows([pay, rent])).size).toBe(0);
  });

  it('never pairs a card purchase with a refund elsewhere', () => {
    const purchase = tx({ amount: 50, date: '2026-06-03', category: 'shopping', account_id: 'card' });
    const refund = tx({ amount: -50, date: '2026-06-04', category: 'shopping', merchant: 'Store refund' });
    expect(classify(rows([purchase, refund])).size).toBe(0);
  });

  it('keeps a refund on a card as a refund', () => {
    const refund = tx({ amount: -40, date: '2026-06-04', category: 'shopping', account_id: 'card', merchant: 'Store payment refund' });
    expect(classify(rows([refund])).size).toBe(0);
  });
});

describe('compute', () => {
  it('lets a rule and then your own edit override the bank category', () => {
    const t = tx({ amount: 30, date: '2026-06-10', category: 'other', merchant: 'NETFLIX.COM' });
    const rule = { id: 'r1', match: 'netflix', rename: 'Netflix', category: 'entertainment', ignore: null };
    const ruled = compute(rows([t], { rules: [rule] }), user).transactions[0];
    expect(ruled.category).toBe('entertainment');
    expect(ruled.merchant).toBe('Netflix');

    const edit = { transaction_id: t.id, name: null, category: 'bills', note: null, tags: [], ignore: null, recurring: null, reviewed: false };
    expect(compute(rows([t], { rules: [rule], edits: [edit] }), user).transactions[0].category).toBe('bills');
  });

  it('leaves ignored transactions out of the right totals', () => {
    const all = tx({ amount: 100, date: '2026-06-10', category: 'shopping' });
    const budgetOnly = tx({ amount: 60, date: '2026-06-11', category: 'shopping' });
    const edit = (id: string, ignore: 'all' | 'budget') => ({ transaction_id: id, name: null, category: null, note: null, tags: [], ignore, recurring: null, reviewed: false });
    const f = compute(rows([all, budgetOnly], { edits: [edit(all.id, 'all'), edit(budgetOnly.id, 'budget')] }), user);
    expect(f.currentSpend).toBe(60);
    expect(f.spentInMonth('shopping', 0)).toBe(0);
  });

  it('counts each part of a split in its own category', () => {
    const t = tx({ amount: 100, date: '2026-06-10', category: 'shopping' });
    const splits = [
      { id: 's1', transaction_id: t.id, category: 'groceries', amount: 70 },
      { id: 's2', transaction_id: t.id, category: 'dining', amount: 30 },
    ];
    const f = compute(rows([t], { splits }), user);
    expect(f.spentInMonth('groceries', 0)).toBe(70);
    expect(f.spentInMonth('dining', 0)).toBe(30);
    expect(f.spentInMonth('shopping', 0)).toBe(0);
  });

  it('expects the median of the last three months of income, not the average', () => {
    const f = compute(
      rows([
        tx({ amount: 5000, date: '2026-02-15', category: 'income' }),
        tx({ amount: 5000, date: '2026-03-15', category: 'income' }),
        tx({ amount: 5000, date: '2026-04-15', category: 'income' }),
        // A bonus month.
        tx({ amount: 12000, date: '2026-05-15', category: 'income' }),
      ]),
      user,
    );
    expect(f.expectedIncome).toBe(5000);
  });

  it('leaves card payments out of bills and subscriptions', () => {
    const out = tx({ amount: 500, date: '2026-06-10', category: 'bills', merchant: 'AUTOMATIC PAYMENT - THANK' });
    const arrive = tx({ amount: -500, date: '2026-06-11', category: 'bills', account_id: 'card', merchant: 'Payment received' });
    const stream = {
      id: 'st1',
      name: 'AUTOMATIC PAYMENT - THANK',
      amount: 500,
      next_date: '2026-07-10',
      frequency: 'MONTHLY',
      kind: 'subscription' as const,
      category: 'other',
      approximate: false,
      transaction_ids: [out.id],
    };
    expect(compute(rows([out, arrive], { recurring: [stream] }), user).recurring).toHaveLength(0);
  });

  it('computes the sample data without errors', () => {
    const f = compute(mock.sampleRows(), mock.user);
    expect(Number.isFinite(f.totals.netWorth)).toBe(true);
    expect(f.currentSpend).toBeGreaterThan(0);
  });

  it('counts your own categories by their kind', () => {
    const categories = [
      { id: 'family', name: 'Family support', color: '#000', icon: 'globe-outline', kind: 'spending' as const, hidden: false, sort: 1 },
      { id: 'investing', name: 'Investing', color: '#000', icon: 'trending-up-outline', kind: 'savings' as const, hidden: false, sort: 2 },
    ];
    const f = compute(
      rows(
        [
          tx({ amount: 300, date: '2026-06-03', category: 'family' }),
          tx({ amount: 1000, date: '2026-06-04', category: 'investing' }),
        ],
        { categories },
      ),
      user,
    );
    expect(f.currentSpend).toBe(300);
    expect(f.spentInMonth('family', 0)).toBe(300);
  });

  it('lets bank data replace imported history for the same account, keeping what you set in the import', () => {
    const imported = { ...ACCOUNTS[0], id: 'rm_chk', item_id: null, source: 'rocket_money', name: 'Checking', balance: 0 };
    const old = tx({ amount: 50, date: '2026-01-10', category: 'dining', account_id: 'rm_chk', source: 'rocket_money' });
    const dup = tx({ amount: 1150, date: '2026-06-01', category: 'family', account_id: 'rm_chk', source: 'rocket_money', merchant: 'Landlord' });
    const bank = tx({ amount: 1150, date: '2026-06-02', category: 'bills', merchant: 'ACH WITHDRAWAL' });
    const edit = { transaction_id: dup.id, name: 'Rent', category: null, note: 'June', tags: [], ignore: null, recurring: null, reviewed: true };
    const categories = [{ id: 'family', name: 'Family', color: '#000', icon: 'home-outline', kind: 'spending' as const, hidden: false, sort: 1 }];
    const f = compute(rows([old, dup, bank], { accounts: [...ACCOUNTS, imported], edits: [edit], categories }), user);

    expect(f.transactions.map((t) => t.id).sort()).toEqual([bank.id, old.id].sort());
    const merged = f.transactions.find((t) => t.id === bank.id)!;
    expect(merged.category).toBe('family');
    expect(merged.merchant).toBe('Rent');
    expect(merged.note).toBe('June');
    // The imported account is folded into the linked one and adds nothing to balances.
    expect(f.transactions.find((t) => t.id === old.id)!.accountId).toBe('chk');
    expect(f.accounts).toHaveLength(ACCOUNTS.length);
  });
});

describe('net worth history', () => {
  it('names the day of each value', () => {
    const f = compute(rows([], { snapshots: [{ day: '2026-02-01', value: 100 }, { day: '2026-06-01', value: 200 }, { day: '2026-06-20', value: 300 }] }), user);
    expect(f.netWorthDays('1M')).toEqual(['2026-06-01', '2026-06-20']);
    expect(f.netWorthDays('All')).toHaveLength(f.netWorthRange('All').length);
  });

  it('has as many days as values with a single reading or none', () => {
    const one = compute(rows([], { snapshots: [{ day: '2026-06-01', value: 200 }] }), user);
    expect(one.netWorthDays('1M')).toEqual(['2026-06-01', '2026-06-01']);
    expect(compute(rows([]), user).netWorthDays('1M')).toEqual(['2026-06-20', '2026-06-20']);
  });
});

describe('category lists', () => {
  const pets = { id: 'pets', name: 'Pets', color: '#C93A78', icon: 'paw-outline', kind: 'spending' as const, hidden: false, sort: 9 };

  it('gives new lists when a category is added, so screens notice', () => {
    const before = compute(rows([]), user);
    const after = compute(rows([], { categories: [pets] }), user);
    expect(before.categoryIds).not.toContain('pets');
    expect(after.categoryIds).toContain('pets');
    expect(after.categoryIds).not.toBe(before.categoryIds);
  });

  it('leaves a hidden category out of the choices only', () => {
    const f = compute(rows([], { categories: [{ ...pets, hidden: true }] }), user);
    expect(f.categoryIds).not.toContain('pets');
    expect(f.allCategoryIds).toContain('pets');
  });
});
