-- Your own categories, and history imported from a Rocket Money export.
-- Run once in the Supabase SQL Editor after the earlier migrations. Safe to run on a database that already
-- holds data, and the app version before this one keeps working after it.

-- ---------------------------------------------------------------------------------------------
-- Categories you add, plus overrides of the built-in ones (a row with a built-in id renames, recolors or
-- hides it). `kind` decides how the money counts: only `spending` counts toward spending and budgets.

create table if not exists public.categories (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[a-z0-9-]+$'),
  name text not null check (length(trim(name)) > 0),
  color text not null,
  icon text not null,
  kind text not null check (kind in ('spending', 'income', 'transfer', 'savings')),
  hidden boolean not null default false,
  sort integer not null default 0,
  primary key (user_id, id)
);

alter table public.categories enable row level security;
revoke all on public.categories from anon;
grant select, insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;

drop policy if exists "Own categories" on public.categories;
create policy "Own categories" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------
-- Imported history. Imported accounts belong to no bank connection, so item_id may be empty, and every
-- account and transaction records where it came from. Imports are written by the server (secret key) only.

alter table public.accounts alter column item_id drop not null;
alter table public.accounts add column if not exists source text not null default 'plaid' check (source in ('plaid', 'rocket_money'));
alter table public.transactions add column if not exists source text not null default 'plaid' check (source in ('plaid', 'rocket_money'));
