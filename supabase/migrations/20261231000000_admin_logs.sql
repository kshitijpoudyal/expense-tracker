-- Admin panel: a log of what the app and server do, readable only by admins.
-- Run once in the Supabase SQL Editor after the earlier migrations. Safe on a database that already holds
-- data: it only adds things. Until it has been run the app works as before and nothing is logged.
--
-- Then make yourself an admin, with the email you sign in with:
--   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.app_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  level text not null check (level in ('info', 'warn', 'error')),
  source text not null check (source in ('app', 'account', 'bank', 'server', 'daily')),
  -- A fixed name such as account.sign_in_failed. `message` says the same in words.
  event text not null check (length(event) <= 60),
  message text not null check (length(message) <= 500),
  user_id uuid references auth.users (id) on delete set null,
  detail jsonb not null default '{}'
);
create index if not exists app_logs_at on public.app_logs (at desc);
create index if not exists app_logs_event on public.app_logs (event, id desc);

alter table public.admins enable row level security;
alter table public.app_logs enable row level security;
-- Only the server writes logs, and nobody becomes an admin through the app.
revoke all on public.admins, public.app_logs from anon, authenticated;
grant all on public.admins, public.app_logs to service_role;
grant select on public.app_logs to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Admins read logs" on public.app_logs;
create policy "Admins read logs" on public.app_logs for select to authenticated using ((select public.is_admin()));

-- Who the ids in the log belong to. Returns nothing to anyone who is not an admin.
create or replace function public.admin_people()
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), u.email::text, 'Someone')
  from auth.users u
  where (select public.is_admin());
$$;
revoke all on function public.admin_people() from public, anon;
grant execute on function public.admin_people() to authenticated;
