#!/usr/bin/env node
// Imports a Rocket Money transaction export into Kay Money.
//
//   node scripts/import-rocket-money.mjs <export.csv> --user <user id> [--dry-run] [--sql <folder>]
//
// With SUPABASE_URL and SUPABASE_SECRET_KEY set, it writes straight to the database. With --sql it writes SQL
// files to run in the Supabase SQL Editor instead, and --dry-run only prints what it would import.
//
// Importing the same file again changes nothing: every row has a stable id, and rows that exist are kept,
// including any change you have made in the app since.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { convert } from './rocket-money.mjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = args.find((a, i) => !a.startsWith('--') && !['--user', '--sql'].includes(args[i - 1]));
const userId = flag('--user');
const sqlDir = flag('--sql');
const dryRun = args.includes('--dry-run');

if (!file || !userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
  console.error('Usage: node scripts/import-rocket-money.mjs <export.csv> --user <user id> [--dry-run] [--sql <folder>]');
  process.exit(1);
}

// Plain rows, in the order they must be written (accounts before their transactions, and so on).
const TABLES = [
  ['categories', ['user_id', 'id', 'name', 'color', 'icon', 'kind', 'hidden', 'sort']],
  ['accounts', ['id', 'user_id', 'item_id', 'source', 'name', 'institution', 'mask', 'kind', 'balance']],
  ['transactions', ['id', 'user_id', 'account_id', 'merchant', 'original_name', 'logo_url', 'category_detailed', 'amount', 'date', 'category', 'pending', 'source']],
  ['transaction_edits', ['transaction_id', 'user_id', 'name', 'category', 'note', 'tags', 'ignore', 'recurring', 'reviewed']],
  ['rules', ['id', 'user_id', 'match', 'rename', 'category', 'ignore']],
];

const data = convert(readFileSync(file, 'utf8'), userId);
const rowsFor = { categories: data.categories, accounts: data.accounts, transactions: data.transactions, transaction_edits: data.edits, rules: data.rules };

const dates = data.transactions.map((t) => t.date).sort();
console.log(`${data.transactions.length} transactions from ${dates[0]} to ${dates[dates.length - 1]}`);
console.log(`${data.accounts.length} accounts, ${data.categories.length} new categories, ${data.edits.length} edits, ${data.rules.length} rules`);

if (dryRun) {
  for (const c of data.categories) console.log(`  category  ${c.name} (${c.kind})`);
  for (const r of data.rules) console.log(`  rule      "${r.match}" -> ${[r.rename && `rename "${r.rename}"`, r.category && `category ${r.category}`].filter(Boolean).join(', ')}`);
} else if (sqlDir) {
  writeSql(sqlDir);
} else {
  await writeDatabase();
}

/** Writes numbered SQL files, each small enough for the SQL Editor. Existing rows are left alone. */
function writeSql(dir) {
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const [table, columns] of TABLES) {
    const rows = rowsFor[table];
    for (let i = 0; i < rows.length; i += 1000) {
      const json = JSON.stringify(rows.slice(i, i + 1000).map((r) => Object.fromEntries(columns.map((c) => [c, r[c]])))).replace(/'/g, "''");
      const cols = columns.join(', ');
      const sql = `insert into public.${table} (${cols})\nselect ${cols} from json_populate_recordset(null::public.${table}, '${json}')\non conflict do nothing;\n`;
      const name = `${String(++n).padStart(2, '0')}-${table}.sql`;
      writeFileSync(path.join(dir, name), sql);
    }
  }
  console.log(`Wrote ${n} SQL files to ${dir}. Run them in name order.`);
}

async function writeDatabase() {
  const url = process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY, or use --sql <folder>.');
    process.exit(1);
  }
  const { createClient } = await import('@supabase/supabase-js');
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  for (const [table] of TABLES) {
    const rows = rowsFor[table];
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from(table).upsert(rows.slice(i, i + 500), { ignoreDuplicates: true });
      if (error) {
        console.error(`${table}: ${error.message}`);
        process.exit(1);
      }
    }
    console.log(`  ${table}: ${rows.length}`);
  }
  console.log('Done. Open the app and pull to refresh.');
}
