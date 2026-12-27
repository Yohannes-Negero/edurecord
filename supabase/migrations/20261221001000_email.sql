-- Email notifications: preference per user, a log that stops duplicate emails, and a function only the server can use to look up emails.
-- NOTE: do not add a blanket "grant execute on all functions ... to authenticated" after this file, it would expose service_emails.
alter table public.profiles add column if not exists email_notifications boolean not null default true;

create table if not exists public.notifications_sent(
  kind text not null, ref text not null, sent_at timestamptz not null default now(), recipients integer not null default 0,
  primary key (kind, ref));
alter table public.notifications_sent enable row level security;      -- no policies: only the server (service role) can use it
revoke all on public.notifications_sent from anon, authenticated;
grant all on public.notifications_sent to service_role;

create or replace function public.service_emails(p_ids uuid[]) returns table(id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text from auth.users u where u.id = any(p_ids) $$;
revoke execute on function public.service_emails(uuid[]) from public, anon, authenticated;
grant execute on function public.service_emails(uuid[]) to service_role;
