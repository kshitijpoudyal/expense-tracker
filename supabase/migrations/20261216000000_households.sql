-- Households: you and your partner see each other's money, each signing in with your own account and
-- linking your own banks. Run once in the Supabase SQL Editor after the earlier migrations. Safe on a
-- database that already holds data, and the app version before this one keeps working after it.
--
-- Rows stay owned by the person who created them (user_id). What changes is who may read them: everyone in
-- your household, except accounts you mark private (and balance-only accounts' transactions).

-- ---------------------------------------------------------------------------------------------
-- Households, members and invites

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our household',
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  -- One household per person.
  user_id uuid not null unique references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  display_name text not null default '',
  color text not null default '#2F7BE5',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.household_invites (
  code text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz
);

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
revoke all on public.households, public.household_members, public.household_invites from anon, authenticated;
grant all on public.households, public.household_members, public.household_invites to service_role;

-- Everyone whose data you may see: you, plus the other members of your household.
create or replace function public.household_peers()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid())
  union
  select m.user_id
  from public.household_members m
  join public.household_members me on me.household_id = m.household_id
  where me.user_id = (select auth.uid());
$$;
revoke all on function public.household_peers() from public, anon;
grant execute on function public.household_peers() to authenticated;

grant select on public.households, public.household_members to authenticated;
drop policy if exists "My household" on public.households;
create policy "My household" on public.households for select to authenticated
  using (id in (select household_id from public.household_members where user_id = (select auth.uid())));
drop policy if exists "My household's members" on public.household_members;
create policy "My household's members" on public.household_members for select to authenticated
  using (user_id in (select public.household_peers()));

-- Creates a single-use invite code for your household, making a household first if you have none.
create or replace function public.create_household_invite(my_name text default '')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  home uuid;
  invite text;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select household_id into home from public.household_members where user_id = me;
  if home is null then
    insert into public.households default values returning id into home;
    insert into public.household_members (household_id, user_id, role, display_name) values (home, me, 'owner', coalesce(my_name, ''));
  end if;
  invite := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.household_invites (code, household_id, created_by) values (invite, home, me);
  return invite;
end;
$$;

-- Joins the household an invite belongs to. Someone already sharing a household with another person must
-- leave it first; a household of one is simply replaced.
create or replace function public.accept_household_invite(invite_code text, my_name text default '')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.household_invites;
  current_home uuid;
begin
  if me is null then raise exception 'Sign in first.'; end if;
  select * into invite from public.household_invites
    where code = upper(trim(invite_code)) and accepted_by is null and expires_at > now()
    for update;
  if invite.code is null then raise exception 'That invite code is not valid or has expired.'; end if;
  select household_id into current_home from public.household_members where user_id = me;
  if current_home = invite.household_id then return current_home; end if;
  if current_home is not null then
    if exists (select 1 from public.household_members where household_id = current_home and user_id <> me) then
      raise exception 'You already share a household. Leave it first.';
    end if;
    delete from public.households where id = current_home;
  end if;
  insert into public.household_members (household_id, user_id, role, display_name, color)
    values (invite.household_id, me, 'member', coalesce(my_name, ''), '#E0393E');
  update public.household_invites set accepted_by = me, accepted_at = now() where code = invite.code;
  return invite.household_id;
end;
$$;

-- Leaves your household. Your data stays yours; you just stop seeing each other's.
create or replace function public.leave_household()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  home uuid;
begin
  select household_id into home from public.household_members where user_id = me;
  if home is null then return; end if;
  delete from public.household_members where user_id = me;
  delete from public.households h where h.id = home and not exists (select 1 from public.household_members m where m.household_id = home);
end;
$$;

revoke all on function public.create_household_invite(text), public.accept_household_invite(text, text), public.leave_household() from public, anon;
grant execute on function public.create_household_invite(text), public.accept_household_invite(text, text), public.leave_household() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Who each account belongs to, and what your partner sees of it

alter table public.accounts
  -- An account belongs to whoever linked it, unless it is marked joint.
  add column if not exists joint boolean not null default false,
  add column if not exists visibility text not null default 'shared' check (visibility in ('shared', 'balance_only', 'private')),
  -- Set on your copy of a joint account your partner also linked, so it is counted once.
  add column if not exists duplicate_of text references public.accounts (id) on delete set null;

-- Only the person who linked an account changes whether it is joint, its visibility or duplicate mark. Sync keeps writing
-- every other column with the secret key.
grant update (joint, visibility, duplicate_of) on public.accounts to authenticated;
drop policy if exists "Own accounts settings" on public.accounts;
create policy "Own accounts settings" on public.accounts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------
-- Reading: your household's rows, minus what is private

drop policy if exists "Own accounts" on public.accounts;
create policy "Own accounts" on public.accounts for select to authenticated
  using (user_id = (select auth.uid()) or (user_id in (select public.household_peers()) and visibility <> 'private'));

drop policy if exists "Own transactions" on public.transactions;
create policy "Own transactions" on public.transactions for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      user_id in (select public.household_peers())
      and exists (select 1 from public.accounts a where a.id = account_id and a.visibility = 'shared')
    )
  );

drop policy if exists "Own recurring" on public.recurring;
create policy "Own recurring" on public.recurring for select to authenticated
  using (user_id in (select public.household_peers()));

drop policy if exists "Own net worth" on public.net_worth_snapshots;
create policy "Own net worth" on public.net_worth_snapshots for select to authenticated
  using (user_id in (select public.household_peers()));

drop policy if exists "Own items" on public.plaid_items;
create policy "Own items" on public.plaid_items for select to authenticated
  using (user_id in (select public.household_peers()));

-- Either of you may categorize, rename, split or note any transaction you can both see.
drop policy if exists "Own edits" on public.transaction_edits;
create policy "Own edits" on public.transaction_edits for all to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id))
  with check (exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id in (select public.household_peers())));

drop policy if exists "Own splits" on public.transaction_splits;
create policy "Own splits" on public.transaction_splits for all to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id))
  with check (exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id in (select public.household_peers())));

-- Rules, budgets and categories: each person keeps their own, and can see the other's.
drop policy if exists "Own rules" on public.rules;
create policy "Own rules" on public.rules for select to authenticated using (user_id in (select public.household_peers()));
drop policy if exists "Own rules write" on public.rules;
create policy "Own rules write" on public.rules for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Own categories" on public.categories;
create policy "Own categories" on public.categories for select to authenticated using (user_id in (select public.household_peers()));
drop policy if exists "Own categories write" on public.categories;
create policy "Own categories write" on public.categories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
