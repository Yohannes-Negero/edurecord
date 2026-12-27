-- EduRecord schema. Run in the Supabase SQL editor (or `supabase db push`).
create type public.app_role as enum ('director','teacher','student');
create type public.stream_t as enum ('natural','social');
create type public.audience_t as enum ('all','students','teachers');
create type public.ticket_status as enum ('open','answered','closed');

create sequence public.student_no_seq start 1000;
create sequence public.staff_no_seq start 100;

create table public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone text check (phone is null or phone ~ '^[0-9+() -]{6,20}$'),
  avatar_path text,
  active boolean not null default true,
  must_change_password boolean not null default true,
  created_at timestamptz not null default now());

-- one role per user; written only by the admin-users Edge Function (service role)
create table public.user_roles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null);

create table public.academic_years(
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 3 and 40),
  starts_on date not null, ends_on date not null,
  is_active boolean not null default false,
  check (ends_on > starts_on));
create unique index one_active_year on public.academic_years(is_active) where is_active;

create table public.terms(
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 40),
  starts_on date not null, ends_on date not null,
  is_active boolean not null default false,
  unique (academic_year_id, name), check (ends_on > starts_on));
create unique index one_active_term on public.terms(is_active) where is_active;

create table public.sections(
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  grade smallint not null check (grade between 9 and 12),
  name text not null check (char_length(btrim(name)) between 1 and 20),
  stream public.stream_t,
  unique (academic_year_id, grade, name),
  unique (id, academic_year_id),
  constraint stream_rule check ((grade >= 11 and stream is not null) or (grade <= 10 and stream is null)));

create table public.subjects(
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Za-z0-9-]{2,12}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  grade smallint not null check (grade between 9 and 12),
  stream public.stream_t,
  constraint stream_rule check ((grade >= 11 and stream is not null) or (grade <= 10 and stream is null)));
create unique index subjects_unique_name on public.subjects(lower(name), grade, stream) nulls not distinct;

create table public.students(
  id uuid primary key references public.profiles(id) on delete cascade,
  student_no integer not null unique default nextval('public.student_no_seq'));
create table public.teachers(
  id uuid primary key references public.profiles(id) on delete cascade,
  staff_no integer not null unique default nextval('public.staff_no_seq'),
  background text check (background is null or char_length(background) <= 500));

create table public.enrollments(
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete restrict,
  section_id uuid not null,
  academic_year_id uuid not null,
  unique (student_id, academic_year_id),
  foreign key (section_id, academic_year_id) references public.sections(id, academic_year_id) on delete restrict);

create table public.teaching_assignments(
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  section_id uuid not null references public.sections(id) on delete restrict,
  term_id uuid not null references public.terms(id) on delete restrict,
  unique (subject_id, section_id, term_id));

create table public.assessments(
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.teaching_assignments(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  max_score numeric(6,2) not null check (max_score > 0 and max_score <= 100),
  created_at timestamptz not null default now());
create unique index assessments_unique_name on public.assessments(assignment_id, lower(name));

create table public.scores(
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  score numeric(6,2) not null check (score >= 0),
  updated_at timestamptz not null default now(),
  unique (assessment_id, student_id));

create table public.result_publications(
  assignment_id uuid primary key references public.teaching_assignments(id) on delete cascade,
  published_at timestamptz,
  locked boolean not null default false);

create table public.announcements(
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 140),
  body text not null check (char_length(body) between 1 and 5000),
  audience public.audience_t not null default 'all',
  author_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now());

create table public.support_tickets(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 2 and 140),
  message text not null check (char_length(message) between 1 and 3000),
  status public.ticket_status not null default 'open',
  reply text check (reply is null or char_length(reply) <= 3000),
  replied_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  replied_at timestamptz);

create table public.audit_log(
  id bigint generated always as identity primary key,
  actor uuid, action text not null, entity text not null, entity_id text,
  created_at timestamptz not null default now());

create index on public.enrollments(section_id);
create index on public.teaching_assignments(teacher_id);
create index on public.teaching_assignments(section_id, term_id);
create index on public.assessments(assignment_id);
create index on public.scores(student_id);
create index on public.announcements(created_at desc);
create index on public.audit_log(created_at desc);

-- ---------- helper functions (used by policies) ----------
create function public.has_role(r public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
                 where ur.user_id = auth.uid() and ur.role = r and p.active) $$;
create function public.is_director() returns boolean language sql stable security definer set search_path = '' as $$ select public.has_role('director') $$;
create function public.assessment_assignment(a uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select assignment_id from public.assessments where id = a $$;
create function public.teaches_assignment(a uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('teacher') and exists (select 1 from public.teaching_assignments where id = a and teacher_id = auth.uid()) $$;
create function public.teaches_section(s uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('teacher') and exists (select 1 from public.teaching_assignments where section_id = s and teacher_id = auth.uid()) $$;
create function public.teaches_student(st uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('teacher') and exists (select 1 from public.teaching_assignments ta join public.enrollments e on e.section_id = ta.section_id
                 where ta.teacher_id = auth.uid() and e.student_id = st) $$;
create function public.assignment_unlocked(a uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.result_publications where assignment_id = a and locked) $$;
create function public.assignment_published_for_me(a uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('student') and exists (
    select 1 from public.teaching_assignments ta
    join public.enrollments e on e.section_id = ta.section_id and e.student_id = auth.uid()
    join public.result_publications rp on rp.assignment_id = ta.id and rp.published_at is not null
    where ta.id = a) $$;

-- ---------- integrity triggers ----------
create function public.trg_assignment_check() returns trigger language plpgsql security definer set search_path = '' as $$
declare s public.sections; sb public.subjects; t public.terms;
begin
  select * into s from public.sections where id = new.section_id;
  select * into sb from public.subjects where id = new.subject_id;
  select * into t from public.terms where id = new.term_id;
  if sb.grade <> s.grade or sb.stream is distinct from s.stream then
    raise exception 'Subject grade or stream does not match the section'; end if;
  if t.academic_year_id <> s.academic_year_id then
    raise exception 'Term and section belong to different academic years'; end if;
  return new; end $$;
create trigger assignment_check before insert or update on public.teaching_assignments for each row execute function public.trg_assignment_check();

create function public.trg_assessment_check() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid := coalesce(new.assignment_id, old.assignment_id); total numeric;
begin
  if not public.assignment_unlocked(a) then raise exception 'Results are locked for this class'; end if;
  if tg_op = 'DELETE' then return old; end if;
  select coalesce(sum(max_score),0) into total from public.assessments where assignment_id = new.assignment_id and id is distinct from new.id;
  if total + new.max_score > 100 then
    raise exception 'Assessment maximums cannot exceed 100 in total (already %)', total; end if;
  return new; end $$;
create trigger assessment_check before insert or update or delete on public.assessments for each row execute function public.trg_assessment_check();

create function public.trg_score_check() returns trigger language plpgsql security definer set search_path = '' as $$
declare am public.assessments; a uuid; sec uuid;
begin
  if tg_op = 'DELETE' then
    select assignment_id into a from public.assessments where id = old.assessment_id;
    if a is not null and not public.assignment_unlocked(a) then raise exception 'Results are locked for this class'; end if;
    return old; end if;
  select * into am from public.assessments where id = new.assessment_id;
  if not public.assignment_unlocked(am.assignment_id) then raise exception 'Results are locked for this class'; end if;
  if new.score > am.max_score then raise exception 'Score % is above the maximum of %', new.score, am.max_score; end if;
  select section_id into sec from public.teaching_assignments where id = am.assignment_id;
  if not exists (select 1 from public.enrollments where student_id = new.student_id and section_id = sec) then
    raise exception 'Student is not enrolled in this section'; end if;
  new.updated_at := now();
  return new; end $$;
create trigger score_check before insert or update or delete on public.scores for each row execute function public.trg_score_check();

-- non-directors can only change phone and avatar; directors cannot deactivate themselves or the last director
create function public.trg_profile_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;          -- service role (Edge Function)
  if not public.is_director() then
    new.full_name := old.full_name; new.active := old.active; new.id := old.id;
    -- the only change a user may make to this flag: true -> false, and only through complete_password_change()
    if not (old.must_change_password and not new.must_change_password and coalesce(current_setting('app.pw_change', true), '') = '1') then
      new.must_change_password := old.must_change_password; end if;
  elsif old.active and not new.active then
    if old.id = auth.uid() then raise exception 'You cannot deactivate yourself'; end if;
    if exists (select 1 from public.user_roles where user_id = old.id and role = 'director')
       and not exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id
                       where ur.role = 'director' and p.active and p.id <> old.id) then
      raise exception 'You cannot deactivate the last director'; end if;
  end if;
  return new; end $$;
create trigger profile_guard before update on public.profiles for each row execute function public.trg_profile_guard();

-- ---------- audit log (written by the database only) ----------
create function public.trg_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare j jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log(actor, action, entity, entity_id)
  values (auth.uid(), tg_op, tg_table_name, coalesce(j->>'id', j->>'assignment_id', j->>'user_id'));
  return null; end $$;
do $$ declare t text; begin
  foreach t in array array['profiles','user_roles','academic_years','terms','sections','subjects','enrollments',
                            'teaching_assignments','assessments','result_publications','announcements','support_tickets'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$s for each row execute function public.trg_audit()', t);
  end loop; end $$;
