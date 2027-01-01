-- Admin panel: everyone who has an account, and what they have been doing.
-- Run once in the Supabase SQL Editor after 20261231000000_admin_logs.sql. It only adds things, and it is safe to run again.

create index if not exists app_logs_user on public.app_logs (user_id, id desc);

-- One row per person. Counts and times only: no balances, transactions or bank names.
-- Returns nothing to anyone who is not an admin.
create or replace function public.admin_users()
returns table (
  id uuid,
  name text,
  email text,
  confirmed boolean,
  admin boolean,
  joined timestamptz,
  last_sign_in timestamptz,
  last_active timestamptz,
  banks bigint,
  banks_waiting bigint,
  last_synced timestamptz,
  errors bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    u.id,
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), u.email::text, 'Someone'),
    coalesce(u.email::text, ''),
    u.email_confirmed_at is not null,
    exists (select 1 from public.admins a where a.user_id = u.id),
    u.created_at,
    u.last_sign_in_at,
    -- Only what the person did in the app counts: the daily sync and Plaid's updates happen without them.
    greatest(u.last_sign_in_at, (select max(l.at) from public.app_logs l where l.user_id = u.id and l.source in ('app', 'account'))),
    (select count(*) from public.plaid_items p where p.user_id = u.id),
    (select count(*) from public.plaid_items p where p.user_id = u.id and p.login_required),
    (select max(p.last_synced_at) from public.plaid_items p where p.user_id = u.id),
    (select count(*) from public.app_logs l where l.user_id = u.id and l.level = 'error' and l.at > now() - interval '7 days')
  from auth.users u
  where (select public.is_admin())
  order by 8 desc nulls last, u.created_at desc;
$$;
revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;

-- Lets the app use the new function straight away.
notify pgrst, 'reload schema';
