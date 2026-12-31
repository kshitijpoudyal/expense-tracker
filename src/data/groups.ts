import type { Totals } from './compute';
import type { Account, IconName } from './types';

type Group = { label: string; icon: IconName; value: number; kind?: Account['kind']; members: Account[] };

/** Your balances by kind of account, with what is left once the cards are paid. */
export function accountGroups(accounts: Account[], totals: Totals): Group[] {
  const groups: Omit<Group, 'members'>[] = [
    { label: 'Card balance', icon: 'card-outline', value: -totals.credit || 0, kind: 'credit' },
    { label: 'Checking', icon: 'wallet-outline', value: totals.checking, kind: 'checking' },
    { label: 'Savings', icon: 'cash-outline', value: totals.savings, kind: 'savings' },
    { label: 'Investments', icon: 'trending-up-outline', value: totals.investments, kind: 'investment' },
    { label: 'Net cash', icon: 'swap-vertical-outline', value: totals.checking + totals.savings + totals.investments - totals.credit },
  ];
  return groups.map((g) => ({ ...g, members: g.kind ? accounts.filter((a) => a.kind === g.kind) : [] }));
}

/** An account's picture, by what kind it is. */
export const KIND_ICON: Record<Account['kind'], IconName> = {
  checking: 'wallet-outline',
  savings: 'cash-outline',
  investment: 'trending-up-outline',
  credit: 'card-outline',
  loan: 'car-outline',
};
