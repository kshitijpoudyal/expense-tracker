import type Ionicons from '@expo/vector-icons/Ionicons';

export type IconName = keyof typeof Ionicons.glyphMap;

/** A built-in category id, or the id of one you created (see the `categories` table). */
export type CategoryId = string;

/**
 * What a category's money is. Only `spending` counts toward spending and budgets. `savings` (investing,
 * goal contributions) is money you kept; `transfer` moves money between your own accounts.
 */
export type CategoryKind = 'spending' | 'income' | 'transfer' | 'savings';

export type Category = { id: CategoryId; name: string; color: string; icon: IconName; kind: CategoryKind };

export const CATEGORY_KINDS: { kind: CategoryKind; label: string }[] = [
  { kind: 'spending', label: 'Spending' },
  { kind: 'savings', label: 'Savings & investing' },
  { kind: 'income', label: 'Income' },
  { kind: 'transfer', label: 'Transfer' },
];

const BUILT_IN_CATEGORIES: Category[] = [
  { id: 'bills', name: 'Bills & Utilities', color: '#5742D6', icon: 'receipt-outline', kind: 'spending' },
  { id: 'dining', name: 'Dining & Drinks', color: '#3D8FE8', icon: 'restaurant-outline', kind: 'spending' },
  { id: 'groceries', name: 'Groceries', color: '#D97A12', icon: 'cart-outline', kind: 'spending' },
  { id: 'shopping', name: 'Shopping', color: '#12998A', icon: 'bag-outline', kind: 'spending' },
  { id: 'auto', name: 'Auto & Transport', color: '#C93A78', icon: 'car-outline', kind: 'spending' },
  { id: 'entertainment', name: 'Entertainment', color: '#A347BA', icon: 'film-outline', kind: 'spending' },
  { id: 'health', name: 'Health & Wellness', color: '#4C9A3A', icon: 'fitness-outline', kind: 'spending' },
  { id: 'travel', name: 'Travel', color: '#C2503A', icon: 'airplane-outline', kind: 'spending' },
  { id: 'other', name: 'Everything else', color: '#A3A0B5', icon: 'ellipsis-horizontal-circle-outline', kind: 'spending' },
  { id: 'transfer', name: 'Transfers', color: '#8A88A0', icon: 'swap-horizontal-outline', kind: 'transfer' },
  { id: 'income', name: 'Income', color: '#2E7D4F', icon: 'cash-outline', kind: 'income' },
];

/** A category as stored. A row with a built-in id renames, recolors or hides that built-in category. */
export type CategoryRow = { id: string; name: string; color: string; icon: string; kind: CategoryKind; hidden: boolean; sort: number };

const registry = new Map<string, Category>();
const hiddenIds = new Set<string>();

/**
 * Every category by id: the built-in ones plus yours. An unknown id (say, a category you deleted) reads as
 * Everything else, so a screen never shows a blank.
 */
export const categories: Record<CategoryId, Category> = new Proxy({} as Record<CategoryId, Category>, {
  get: (_, id) => registry.get(String(id)) ?? registry.get('other')!,
  has: (_, id) => registry.has(String(id)),
  ownKeys: () => [...registry.keys()],
  getOwnPropertyDescriptor: (_, id) => (registry.has(String(id)) ? { enumerable: true, configurable: true, value: registry.get(String(id)) } : undefined),
});

/** The categories you can pick, in display order. Hidden ones are left out but still show on old transactions. */
export const categoryIds: CategoryId[] = [];

/** Loads your categories on top of the built-in ones. Called whenever data is (re)computed. */
export function setCategories(rows: CategoryRow[]) {
  registry.clear();
  hiddenIds.clear();
  for (const c of BUILT_IN_CATEGORIES) registry.set(c.id, c);
  const sorted = [...rows].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  for (const r of sorted) {
    registry.set(r.id, { id: r.id, name: r.name, color: r.color, icon: r.icon as IconName, kind: r.kind });
    if (r.hidden) hiddenIds.add(r.id);
  }
  // Built-in categories first, in their usual order, then yours; transfers and income last.
  const builtIn = BUILT_IN_CATEGORIES.map((c) => c.id).filter((id) => id !== 'transfer' && id !== 'income');
  const custom = sorted.map((r) => r.id).filter((id) => !BUILT_IN_CATEGORIES.some((c) => c.id === id));
  categoryIds.splice(0, categoryIds.length, ...[...builtIn, ...custom, 'transfer', 'income'].filter((id) => !hiddenIds.has(id)));
}
setCategories([]);

export const isBuiltIn = (id: CategoryId) => BUILT_IN_CATEGORIES.some((c) => c.id === id);
export const isHidden = (id: CategoryId) => hiddenIds.has(id);

/** Only spending categories count toward spending; income, transfers and savings move money around. */
export const isSpending = (category: CategoryId) => categories[category].kind === 'spending';
export const isIncome = (category: CategoryId) => categories[category].kind === 'income';

export type Account = {
  id: string;
  name: string;
  institution: string;
  mask: string;
  kind: 'checking' | 'savings' | 'credit' | 'investment' | 'loan';
  balance: number;
  /** Whose account it is, seen from the signed-in person. */
  owner: Owner;
  /** What your partner sees of it. */
  visibility: Visibility;
  /** True when you linked it, so you can change who it belongs to and who sees it. */
  mine: boolean;
};

export type Owner = 'me' | 'partner' | 'joint';
export type Visibility = 'shared' | 'balance_only' | 'private';
export const VISIBILITY_LABELS: Record<Visibility, string> = {
  shared: 'Shared',
  balance_only: 'Balance only',
  private: 'Private',
};

/** Whose money the screens show: yours, your partner's, or both together. */
export type Scope = 'me' | 'partner' | 'together';

export type Recurring = {
  id: string;
  name: string;
  amount: number;
  /** Days from today until the next charge. */
  dueIn: number;
  /** How often it is charged, in Plaid's words, such as MONTHLY. */
  frequency: string;
  kind: 'subscription' | 'bill';
  category: CategoryId;
  color: string;
  approximate?: boolean;
};

/** `budget` leaves a transaction out of budgets only; `all` leaves it out of every total. */
export type Ignore = 'none' | 'budget' | 'all';

export const IGNORE_LABELS: Record<Ignore, string> = {
  none: "Don't ignore",
  budget: 'From budget',
  all: 'From everything',
};

export type Split = { category: CategoryId; amount: number };

export type Transaction = {
  id: string;
  /** The name shown in the app: your rename, a rule's rename, or the bank's merchant name. */
  merchant: string;
  /** The merchant name as the bank reported it, before any rename. */
  bankMerchant: string;
  /** The raw text from the bank statement, e.g. "AMAZON MKTPLACE PMTS". */
  description: string;
  logoUrl: string | null;
  /** Spending is positive and refunds negative. Income is positive money coming in. */
  amount: number;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  daysAgo: number;
  category: CategoryId;
  accountId: string;
  account: string;
  accountMask: string;
  institution: string;
  pending: boolean;
  note: string;
  tags: string[];
  ignore: Ignore;
  recurring: boolean;
  reviewed: boolean;
  /** Empty unless the transaction is split; the parts then replace it in every total. */
  splits: Split[];
};

/** Money coming in shows as positive. */
export const isInflow = (t: Pick<Transaction, 'category' | 'amount'>) => isIncome(t.category) || t.amount < 0;

/**
 * Income is stored as a positive amount coming in; every other category as a positive amount going out.
 * Moving an amount across that line (say, a deposit filed under Income) flips its sign.
 */
export const signFor = (from: CategoryId, to: CategoryId, amount: number) => (isIncome(from) === isIncome(to) ? amount : -amount);

/**
 * What a transaction adds to each category: the whole amount, or one entry per part of a split.
 * Fully ignored transactions add nothing.
 */
export function partsOf(t: Transaction): Split[] {
  if (t.ignore === 'all') return [];
  if (!t.splits.length) return [{ category: t.category, amount: t.amount }];
  // Parts are stored as positive amounts and take the transaction's direction.
  const sign = Math.sign(t.amount) || 1;
  return t.splits.map((s) => ({ category: s.category, amount: signFor(t.category, s.category, sign * s.amount) }));
}

/** How much a transaction adds to spending, after splits and ignores. Refunds count as negative. */
export const spendOf = (t: Transaction) => partsOf(t).reduce((sum, p) => sum + (isSpending(p.category) ? p.amount : 0), 0);

export type Rule = { id: string; match: string; rename: string | null; category: CategoryId | null; ignore: Ignore | null };

export type Budget = { category: CategoryId; limit: number };

/** A change to a transaction. `null` clears your earlier change and goes back to the bank's value. */
export type TransactionPatch = Partial<{
  name: string | null;
  category: CategoryId | null;
  note: string | null;
  tags: string[];
  ignore: Ignore | null;
  recurring: boolean | null;
  reviewed: boolean;
}>;

/** Rows as stored in Supabase. Sample mode builds the same shape, so both run through one code path. */
export type Rows = {
  /** `source` is `rocket_money` for accounts and transactions brought in from a Rocket Money export; Plaid otherwise. */
  accounts: {
    id: string;
    item_id: string | null;
    source?: string;
    /** Who linked it. Absent in sample data, where everything is yours. */
    user_id?: string;
    joint?: boolean;
    visibility?: Visibility;
    duplicate_of?: string | null;
    name: string; institution: string; mask: string; kind: Account['kind']; balance: number; updated_at: string }[];
  transactions: {
    id: string;
    account_id: string;
    merchant: string;
    original_name: string | null;
    logo_url: string | null;
    amount: number;
    date: string;
    category: string;
    pending: boolean;
    source?: string;
  }[];
  recurring: {
    id: string;
    item_id?: string;
    name: string;
    amount: number;
    next_date: string | null;
    frequency: string;
    kind: Recurring['kind'] | 'income';
    category: string;
    approximate: boolean;
    transaction_ids: string[];
  }[];
  snapshots: { day: string; value: number; user_id?: string }[];
  items: { item_id: string; user_id?: string; institution_name: string | null; login_required: boolean; last_synced_at: string | null }[];
  edits: {
    transaction_id: string;
    name: string | null;
    category: string | null;
    note: string | null;
    tags: string[];
    ignore: Ignore | null;
    recurring: boolean | null;
    reviewed: boolean;
  }[];
  splits: { id: string; transaction_id: string; category: string; amount: number }[];
  rules: { id: string; match: string; rename: string | null; category: string | null; ignore: Ignore | null }[];
  budgets: { category: string; amount: number }[];
  categories: CategoryRow[];
  /** The people in your household, you included. Empty when you share with no one. */
  members: { user_id: string; display_name: string; color: string }[];
};
