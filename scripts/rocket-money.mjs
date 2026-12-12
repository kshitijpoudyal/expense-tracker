// Turns a Rocket Money transaction export (CSV) into Kay Money rows: accounts, transactions, your edits
// (custom names, notes, tags, ignores), your categories, and rules that file new bank transactions the way
// you filed them in Rocket Money. Used by import-rocket-money.mjs; nothing here touches the database.

import { createHash } from 'node:crypto';

export const SOURCE = 'rocket_money';

/** Rocket Money categories that have a built-in Kay Money equivalent. Everything else becomes your own category. */
const BUILT_IN = {
  Groceries: 'groceries',
  'Dining & Drinks': 'dining',
  Shopping: 'shopping',
  'Auto & Transport': 'auto',
  'Bills & Utilities': 'bills',
  'Travel & Vacation': 'travel',
  'Entertainment & Rec.': 'entertainment',
  'Health & Wellness': 'health',
  Uncategorized: 'other',
  Income: 'income',
  'Credit Card Payment': 'transfer',
  'Internal Transfers': 'transfer',
  'Savings Transfer': 'transfer',
};

/** Your own Rocket Money categories that are not spending. */
const KINDS = { Investment: 'savings' };

const COLORS = ['#D98C5F', '#5FAF8F', '#C47AB0', '#7FA3D1', '#E8A0B4', '#8FC6A4', '#F0C987', '#7BC4CF', '#B49AE0', '#F29E7A', '#6C8CE8', '#A9ABB3'];

const ICONS = [
  [/rent|housing|house|home|mortgage/i, 'home-outline'],
  [/loan|debt|finance|fee|tax|legal/i, 'card-outline'],
  [/invest/i, 'trending-up-outline'],
  [/medical|health|pharm/i, 'medkit-outline'],
  [/gift|donation|charit|wedding/i, 'gift-outline'],
  [/educat|career|school|course/i, 'school-outline'],
  [/pet/i, 'paw-outline'],
  [/game|hobb/i, 'game-controller-outline'],
  [/software|tech|stream|subscription/i, 'laptop-outline'],
  [/nepal|family|travel/i, 'globe-outline'],
  [/personal|care/i, 'heart-outline'],
  [/settle|mine|reimburs|review/i, 'people-outline'],
  [/cash|check/i, 'cash-outline'],
];

/** Parses CSV text (RFC 4180: quoted fields, doubled quotes, newlines inside quotes) into objects by header. */
export function parseCsv(text) {
  const records = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((f) => f !== '')) records.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some((f) => f !== '')) records.push(row);
  }
  const [header, ...body] = records;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.replace(/^﻿/, '').trim(), (r[i] ?? '').trim()])));
}

const hash = (...parts) => createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0, 24);
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';

function accountKind(type, name) {
  if (/credit/i.test(type)) return 'credit';
  if (/loan/i.test(type)) return 'loan';
  if (/invest|brokerage/i.test(type)) return 'investment';
  if (/saving/i.test(type) || /saving|vault|emergency|rainy|house|hustle|fund/i.test(name)) return 'savings';
  return 'checking';
}

/**
 * @param {string} csv The export's text.
 * @param {string} userId The Kay Money user the history belongs to.
 * @param {{ existingCategories?: string[] }} [options] Ids of categories the user already has, so they are not overwritten.
 */
export function convert(csv, userId, options = {}) {
  const records = parseCsv(csv);
  const existing = new Set(options.existingCategories ?? []);

  // Categories: built-in where Rocket Money has an equivalent, your own otherwise.
  const categoryOf = new Map();
  const categories = [];
  for (const name of [...new Set(records.map((r) => r.Category).filter(Boolean))].sort()) {
    if (name in BUILT_IN) {
      categoryOf.set(name, BUILT_IN[name]);
      continue;
    }
    const id = slug(name);
    categoryOf.set(name, id);
    if (existing.has(id)) continue;
    categories.push({
      user_id: userId,
      id,
      name,
      color: COLORS[categories.length % COLORS.length],
      icon: ICONS.find(([re]) => re.test(name))?.[1] ?? 'pricetag-outline',
      kind: KINDS[name] ?? 'spending',
      hidden: false,
      sort: 100 + categories.length,
    });
  }
  // "Ignore" in Rocket Money means "leave this out": kept under Everything else and ignored everywhere.
  const IGNORE_CATEGORY = 'Ignore';
  if (categoryOf.has(IGNORE_CATEGORY)) {
    categoryOf.set(IGNORE_CATEGORY, 'other');
    const i = categories.findIndex((c) => c.id === 'ignore');
    if (i >= 0) categories.splice(i, 1);
  }

  // Accounts: one per institution, account name and last four digits.
  const accounts = new Map();
  const accountId = (r) => {
    const key = [r['Institution Name'], r['Account Name'], r['Account Number']].join('|');
    if (!accounts.has(key)) {
      accounts.set(key, {
        id: `rm_${hash(userId, key)}`,
        user_id: userId,
        item_id: null,
        source: SOURCE,
        name: r['Account Name'] || 'Account',
        institution: r['Institution Name'] || 'Rocket Money',
        mask: (r['Account Number'] || '').slice(-4),
        kind: accountKind(r['Account Type'] || '', r['Account Name'] || ''),
        balance: 0,
      });
    }
    return accounts.get(key).id;
  };

  const transactions = [];
  const edits = [];
  const seen = new Map();
  for (const r of records) {
    const amount = Number(r.Amount);
    if (!r.Date || !Number.isFinite(amount)) continue;
    const account = accountId(r);
    const category = categoryOf.get(r.Category) ?? 'other';
    // Identical rows (same account, day, amount and text) get a running number so each keeps its own id.
    const base = [account, r.Date, r.Amount, r.Name, r.Description].join('|');
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = `rm_${hash(userId, base, String(n))}`;
    transactions.push({
      id,
      user_id: userId,
      account_id: account,
      merchant: r.Name || r.Description || 'Transaction',
      original_name: r.Description || null,
      logo_url: null,
      category_detailed: null,
      // Like bank data: money out positive, money in negative, except income, which is stored as a positive amount.
      amount: category === 'income' ? Math.abs(amount) : amount,
      date: r.Date,
      category,
      pending: false,
      source: SOURCE,
    });

    const ignored = r['Ignored From'] || (r.Category === IGNORE_CATEGORY ? 'everything' : '');
    const ignore = /everything/i.test(ignored) ? 'all' : /budget/i.test(ignored) ? 'budget' : null;
    const tags = (r['Transaction Tags'] || '')
      .split(/[,;]/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (r['Custom Name'] || r.Note || tags.length || ignore) {
      edits.push({
        transaction_id: id,
        user_id: userId,
        name: r['Custom Name'] || null,
        category: null,
        note: r.Note || null,
        tags,
        ignore,
        recurring: null,
        reviewed: true,
      });
    }
  }

  return { categories, accounts: [...accounts.values()], transactions, edits, rules: rulesFrom(transactions, edits, userId) };
}

/**
 * Rules that file new bank transactions the way you filed them in Rocket Money:
 * - a rename you used on every transaction from a merchant (at least twice), and
 * - one of your own categories you used for at least 90% of a merchant's transactions (at least three).
 * Merchant names that carry reference numbers are skipped, since they would never match again.
 */
export function rulesFrom(transactions, edits, userId) {
  const nameOf = new Map(edits.filter((e) => e.name).map((e) => [e.transaction_id, e.name]));
  const byMerchant = new Map();
  for (const t of transactions) byMerchant.set(t.merchant, [...(byMerchant.get(t.merchant) ?? []), t]);

  const rules = [];
  for (const [merchant, list] of byMerchant) {
    if (merchant.length > 40 || /\d{4,}/.test(merchant)) continue;
    const renames = new Set(list.map((t) => nameOf.get(t.id) ?? null));
    const rename = renames.size === 1 && list.length >= 2 ? [...renames][0] : null;

    const counts = new Map();
    for (const t of list) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
    const [top, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
    const custom = !Object.values(BUILT_IN).includes(top);
    const category = custom && list.length >= 3 && count / list.length >= 0.9 ? top : null;

    if (rename || category) rules.push({ id: hashUuid(userId, merchant), user_id: userId, match: merchant, rename, category, ignore: null });
  }
  return rules;
}

/** A stable UUID, so importing again updates the same rules instead of adding copies. */
function hashUuid(...parts) {
  const h = createHash('sha256').update(parts.join('\u0000')).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
