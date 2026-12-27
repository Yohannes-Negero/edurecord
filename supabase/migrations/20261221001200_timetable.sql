-- Timetables: school periods and weekly lessons per section. The database refuses double-booked teachers and sections.
create table public.periods(
  id uuid primary key default gen_random_uuid(),
  label text not null check (char_length(btrim(label)) between 1 and 30),
  starts_at time not null, ends_at time not null,
  position smallint not null unique check (position between 1 and 20),
  is_break boolean not null default false,
  check (ends_at > starts_at));

create table public.timetable_slots(
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.teaching_assignments(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  period_id uuid not null references public.periods(id) on delete restrict,
  room text check (room is null or char_length(btrim(room)) between 1 and 30),
  term_id uuid not null, teacher_id uuid not null, section_id uuid not null);   -- the last three are filled in by the database
create unique index slot_teacher_clash on public.timetable_slots(term_id, weekday, period_id, teacher_id);
create unique index slot_section_clash on public.timetable_slots(term_id, weekday, period_id, section_id);
create index on public.timetable_slots(assignment_id);
create index on public.timetable_slots(section_id, term_id);

create or replace function public.trg_slot_fill() returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.teaching_assignments; pb boolean;
begin
  select * into a from public.teaching_assignments where id = new.assignment_id;
  new.term_id := a.term_id; new.teacher_id := a.teacher_id; new.section_id := a.section_id;
  select is_break into pb from public.periods where id = new.period_id;
  if pb then raise exception 'Classes cannot be placed in a break period'; end if;
  return new; end $$;
create trigger slot_fill before insert or update on public.timetable_slots for each row execute function public.trg_slot_fill();

alter table public.periods enable row level security; alter table public.timetable_slots enable row level security;
grant select, insert, update, delete on public.periods, public.timetable_slots to authenticated;
grant all on public.periods, public.timetable_slots to service_role;
revoke all on public.periods, public.timetable_slots from anon;
create policy director_all on public.periods for all to authenticated using (public.is_director()) with check (public.is_director());
create policy members_read on public.periods for select to authenticated using (public.is_member());
create policy director_all on public.timetable_slots for all to authenticated using (public.is_director()) with check (public.is_director());
create policy teacher_slots on public.timetable_slots for select to authenticated using (public.has_role('teacher') and teacher_id = auth.uid());
create policy student_slots on public.timetable_slots for select to authenticated using (
  public.has_role('student') and exists (select 1 from public.enrollments e where e.student_id = auth.uid() and e.section_id = timetable_slots.section_id));
create trigger audit_periods after insert or update or delete on public.periods for each row execute function public.trg_audit();
create trigger audit_timetable_slots after insert or update or delete on public.timetable_slots for each row execute function public.trg_audit();

create or replace function public.audit_label(t text, j jsonb) returns text language plpgsql stable security definer set search_path = '' as $$
begin
  return case t
    when 'profiles' then j->>'full_name'
    when 'user_roles' then public.audit_person((j->>'user_id')::uuid) || ' (' || (j->>'role') || ')'
    when 'academic_years' then j->>'name'
    when 'terms' then j->>'name'
    when 'sections' then 'Grade ' || (j->>'grade') || ' ' || (j->>'name')
    when 'subjects' then (j->>'name') || ' (' || (j->>'code') || ')'
    when 'enrollments' then public.audit_person((j->>'student_id')::uuid) || ' in ' || public.audit_section((j->>'section_id')::uuid)
    when 'teaching_assignments' then public.audit_person((j->>'teacher_id')::uuid) || ' teaches '
         || coalesce((select name from public.subjects where id = (j->>'subject_id')::uuid), 'a subject') || ' in ' || public.audit_section((j->>'section_id')::uuid)
    when 'assessments' then (j->>'name') || ' (out of ' || (j->>'max_score') || ') · ' || public.audit_assignment((j->>'assignment_id')::uuid)
    when 'result_publications' then public.audit_assignment((j->>'assignment_id')::uuid)
    when 'announcements' then j->>'title'
    when 'support_tickets' then j->>'subject'
    when 'parent_students' then public.audit_person((j->>'parent_id')::uuid) || ' is ' || lower(coalesce(j->>'relationship','parent')) || ' of ' || public.audit_person((j->>'student_id')::uuid)
    when 'periods' then (j->>'label') || ' (' || left(j->>'starts_at', 5) || '-' || left(j->>'ends_at', 5) || ')'
    when 'timetable_slots' then public.audit_assignment((j->>'assignment_id')::uuid) || ' · ' || (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[(j->>'weekday')::int]
         || ' · ' || coalesce((select label from public.periods where id = (j->>'period_id')::uuid), 'period')
    else null end;
end $$;

-- Timetable for the signed-in teacher or student, or for a parent's child.
create or replace function public.my_timetable(p_term uuid default null, p_student uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; v_student uuid; v_section uuid; per jsonb; sl jsonb;
begin
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'label', label, 'starts', to_char(starts_at, 'HH24:MI'), 'ends', to_char(ends_at, 'HH24:MI'), 'is_break', is_break) order by position), '[]'::jsonb)
    into per from public.periods;
  if public.has_role('teacher') then
    select coalesce(jsonb_agg(jsonb_build_object('weekday', s.weekday, 'period_id', s.period_id, 'subject', sb.name, 'section', public.audit_section(s.section_id), 'teacher', null, 'room', s.room)), '[]'::jsonb)
      into sl from public.timetable_slots s join public.teaching_assignments ta on ta.id = s.assignment_id join public.subjects sb on sb.id = ta.subject_id
      where s.term_id = v_term and s.teacher_id = auth.uid();
  else
    if public.has_role('student') then v_student := auth.uid();
    elsif public.has_role('parent') and public.is_parent_of(p_student) then v_student := p_student;
    else raise exception 'Not allowed' using errcode = '42501'; end if;
    select e.section_id into v_section from public.enrollments e join public.sections sc on sc.id = e.section_id
      join public.terms t on t.academic_year_id = sc.academic_year_id where e.student_id = v_student and t.id = v_term;
    select coalesce(jsonb_agg(jsonb_build_object('weekday', s.weekday, 'period_id', s.period_id, 'subject', sb.name, 'section', null, 'teacher', tp.full_name, 'room', s.room)), '[]'::jsonb)
      into sl from public.timetable_slots s join public.teaching_assignments ta on ta.id = s.assignment_id join public.subjects sb on sb.id = ta.subject_id
      join public.profiles tp on tp.id = ta.teacher_id where s.term_id = v_term and s.section_id = v_section;
  end if;
  return jsonb_build_object('term_id', v_term, 'periods', per, 'slots', coalesce(sl, '[]'::jsonb));
end $$;
revoke execute on function public.my_timetable(uuid, uuid) from public, anon;
grant execute on function public.my_timetable(uuid, uuid) to authenticated;
