import { parseDate } from '@/lib/format';

import type { Rows } from './types';

/**
 * Corrections to the bank's categories that need more than one transaction to see.
 *
 * The bank files each transaction on its own, so it misses two things that matter for every total:
 * - A credit card payment is money moving between your own accounts. The purchases on the card already
 *   count as spending, so counting the payment too would count them twice.
 * - A paycheck sometimes arrives filed as a transfer, which leaves income at zero.
 *
 * Returns the corrected category for each transaction that needs one. Your own edits and rules still win.
 */
export function classify(rows: Pick<Rows, 'accounts' | 'transactions'>): Map<string, 'transfer' | 'income'> {
  const kindOf = new Map(rows.accounts.map((a) => [a.id, a.kind]));
  const out = new Map<string, 'transfer' | 'income'>();

  type Flow = { id: string; account: string; cents: number; day: number; onCard: boolean; stored: string; name: string };
  // Imported history already carries the categories you chose, so only bank data is corrected.
  const flows: Flow[] = rows.transactions.filter((t) => t.source !== 'rocket_money').map((t) => {
    const kind = kindOf.get(t.account_id);
    // Income is stored as a positive amount coming in; everything else as positive going out.
    const signed = t.category === 'income' ? -Math.abs(Number(t.amount)) : Number(t.amount);
    return {
      id: t.id,
      account: t.account_id,
      cents: Math.round(signed * 100),
      day: Math.round(parseDate(t.date).getTime() / 86_400_000),
      onCard: kind === 'credit' || kind === 'loan',
      stored: t.category,
      name: `${t.merchant}\n${t.original_name ?? ''}`,
    };
  });

  // 1. Paychecks filed as transfers count as income.
  for (const f of flows) {
    if (f.cents < 0 && !f.onCard && f.stored === 'transfer' && PAYROLL.test(f.name)) out.set(f.id, 'income');
  }

  // 2. Money that leaves one of your accounts and arrives in another within a few days is a transfer.
  // Only payments arriving on a card or loan, and pairs the bank already half-recognised as a transfer, are
  // matched, so a paycheck and an unrelated bill of the same amount are never paired, and neither is a
  // purchase on a card with a refund elsewhere.
  const inflows = new Map<number, Flow[]>();
  for (const f of flows) {
    if (f.cents < 0 && !out.has(f.id) && f.stored !== 'income') inflows.set(-f.cents, [...(inflows.get(-f.cents) ?? []), f]);
  }
  const paired = new Set<string>();
  for (const o of flows) {
    if (o.cents <= 0) continue;
    const candidates = (inflows.get(o.cents) ?? []).filter(
      (i) =>
        !paired.has(i.id) &&
        i.account !== o.account &&
        Math.abs(i.day - o.day) <= PAIR_DAYS &&
        ((i.onCard && REFILE.has(i.stored) && !o.onCard) || o.stored === 'transfer' || i.stored === 'transfer'),
    );
    if (!candidates.length) continue;
    const match = candidates.reduce((best, i) => (Math.abs(i.day - o.day) < Math.abs(best.day - o.day) ? i : best));
    paired.add(match.id);
    out.set(o.id, 'transfer');
    out.set(match.id, 'transfer');
  }

  // 3. Card payments whose other side isn't linked: the payment arriving on a card, or leaving a bank account
  // with a description that says it is a card payment.
  for (const f of flows) {
    if (out.has(f.id) || !REFILE.has(f.stored)) continue;
    if (f.onCard && f.cents < 0 && PAYMENT_IN.test(f.name)) out.set(f.id, 'transfer');
    else if (!f.onCard && f.cents > 0 && CARD_PAYMENT_OUT.test(f.name)) out.set(f.id, 'transfer');
  }

  return out;
}

const PAIR_DAYS = 4;

/** Only these bank categories are refiled by description alone. A refund filed under Shopping stays a refund. */
const REFILE = new Set(['bills', 'other', 'transfer']);

const PAYROLL = /payroll|direct dep|dir dep|salary|paycheck|\bgusto\b|\badp\b|paychex|early pay/i;

/** How card issuers describe a payment arriving on the card. */
const PAYMENT_IN = /payment|thank you|autopay|\bepay\b/i;

/** How banks describe a payment leaving for a credit card. */
const CARD_PAYMENT_OUT = /(credit\s*card|\bcard\b|\bcrd\b|applecard|amex|discover|capital one|citi).{0,30}(payment|pmt|pymt|epay|autopay)|\bepayment\b/i;
