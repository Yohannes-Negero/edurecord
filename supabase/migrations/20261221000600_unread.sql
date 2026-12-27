-- Stage 5a: "new" indicators. Each user remembers when they last looked at announcements and at their support messages.
alter table public.profiles
  add column announcements_seen_at timestamptz not null default now(),
  add column tickets_seen_at timestamptz not null default now();
