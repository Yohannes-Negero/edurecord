-- Parent accounts, step 2 of 2 (run after step 1).
-- A parent is linked to one or more students and can only see those children, through the functions below.
create table if not exists public.parent_students(
  parent_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  relationship text not null default 'Parent' check (char_length(btrim(relationship)) between 2 and 30),
  created_at timestamptz not null default now(),
  primary key (parent_id, student_id));
create index if not exists parent_students_student on public.parent_students(student_id);
alter table public.parent_students enable row level security;
grant select, insert, update, delete on public.parent_students to authenticated;
grant all on public.parent_students to service_role;
revoke all on public.parent_students from anon;
create policy director_all on public.parent_students for all to authenticated using (public.is_director()) with check (public.is_director());
create policy parent_reads_links on public.parent_students for select to authenticated using (parent_id = auth.uid() and public.has_role('parent'));

create or replace function public.trg_parent_link_check() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.user_roles where user_id = new.parent_id and role = 'parent') then
    raise exception 'That account is not a parent account'; end if;
  return new; end $$;
create trigger parent_link_check before insert or update on public.parent_students for each row execute function public.trg_parent_link_check();
create trigger audit_parent_students after insert or update or delete on public.parent_students for each row execute function public.trg_audit();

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
    else null end;
end $$;

drop policy if exists read_announcements on public.announcements;
create policy read_announcements on public.announcements for select to authenticated using (
  public.is_member() and (audience = 'all'
    or (audience = 'students' and public.has_role('student'))
    or (audience = 'teachers' and public.has_role('teacher'))
    or (audience = 'parents' and public.has_role('parent'))));

create or replace function public.is_parent_of(p_student uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('parent') and exists (select 1 from public.parent_students where parent_id = auth.uid() and student_id = p_student) $$;

create or replace function public.my_children() returns table(student_id uuid, full_name text, student_no integer, section text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('parent') then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select ps.student_id, p.full_name, st.student_no,
      (select public.audit_section(e.section_id) from public.enrollments e join public.academic_years y on y.id = e.academic_year_id
        where e.student_id = ps.student_id order by y.is_active desc, y.starts_on desc limit 1)
    from public.parent_students ps join public.profiles p on p.id = ps.student_id join public.students st on st.id = ps.student_id
    where ps.parent_id = auth.uid() and p.active order by p.full_name;
end $$;

create or replace function public.child_subjects(p_student uuid) returns table(code text, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_parent_of(p_student) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select sb.code, sb.name from public.enrollments e join public.sections s on s.id = e.section_id
    join public.academic_years y on y.id = e.academic_year_id
    join public.subjects sb on sb.grade = s.grade and sb.stream is not distinct from s.stream
    where e.student_id = p_student and y.id = (select e2.academic_year_id from public.enrollments e2 join public.academic_years y2 on y2.id = e2.academic_year_id
                                              where e2.student_id = p_student order by y2.is_active desc, y2.starts_on desc limit 1)
    order by sb.name;
end $$;

-- the student's own report card and overview now run through shared "_for" functions, which parents reach only through the checks below
create or replace function public.report_card_for(p_student uuid, p_term uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; v_section uuid; v_all boolean; v_avg numeric; v_rank int; v_size int; v_subjects jsonb;
begin
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  select e.section_id into v_section from public.enrollments e
    join public.sections s on s.id = e.section_id
    join public.terms t on t.academic_year_id = s.academic_year_id
    where e.student_id = p_student and t.id = v_term;
  if v_section is null then
    return jsonb_build_object('term_id', v_term, 'subjects', '[]'::jsonb, 'all_published', false); end if;

  select coalesce(bool_and(rp.published_at is not null), false) into v_all
    from public.teaching_assignments ta left join public.result_publications rp on rp.assignment_id = ta.id
    where ta.section_id = v_section and ta.term_id = v_term;

  select coalesce(jsonb_agg(x order by x->>'subject'), '[]'::jsonb) into v_subjects from (
    select jsonb_build_object('subject', sb.name, 'code', sb.code, 'scaled', ss.scaled,
      'rating', case when ss.scaled is null then null else public.rating_for(ss.scaled) end,
      'assessments', (select coalesce(jsonb_agg(jsonb_build_object('name', am.name, 'max', am.max_score, 'score', sc.score) order by am.created_at), '[]'::jsonb)
                      from public.assessments am left join public.scores sc on sc.assessment_id = am.id and sc.student_id = p_student
                      where am.assignment_id = ta.id)) x
    from public.teaching_assignments ta
    join public.subjects sb on sb.id = ta.subject_id
    join public.section_scaled(v_section, v_term) ss on ss.assignment_id = ta.id and ss.student_id = p_student and ss.published
    where ta.section_id = v_section and ta.term_id = v_term) q;

  select avg(scaled) into v_avg from public.section_scaled(v_section, v_term) where student_id = p_student and published and scaled is not null;
  if v_all and v_avg is not null then
    select count(*) into v_size from public.enrollments where section_id = v_section;
    select 1 + count(*) into v_rank from (
      select student_id, avg(scaled) a from public.section_scaled(v_section, v_term) where scaled is not null group by student_id) o
      where o.a > v_avg;
  end if;
  return jsonb_build_object('term_id', v_term, 'subjects', v_subjects, 'all_published', v_all,
    'average', round(v_avg, 1), 'rating', case when v_avg is null then null else public.rating_for(v_avg) end,
    'rank', v_rank, 'section_size', v_size); end $$;
create or replace function public.student_overview_for(p_student uuid, p_term uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; v_section uuid; v_size int; subjects jsonb; trend jsonb;
begin
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  select e.section_id into v_section from public.enrollments e
    join public.sections s on s.id = e.section_id join public.terms t on t.academic_year_id = s.academic_year_id
    where e.student_id = p_student and t.id = v_term;
  if v_section is not null then
    select count(*) into v_size from public.enrollments where section_id = v_section;
    select coalesce(jsonb_agg(jsonb_build_object('subject', sb.name, 'scaled', mine.scaled,
             'class_avg', case when v_size >= 5 then (select round(avg(o.scaled), 1) from public.section_scaled(v_section, v_term) o
                                                      where o.assignment_id = ta.id and o.scaled is not null) end) order by sb.name), '[]'::jsonb)
      into subjects
      from public.teaching_assignments ta join public.subjects sb on sb.id = ta.subject_id
      join public.section_scaled(v_section, v_term) mine on mine.assignment_id = ta.id and mine.student_id = p_student and mine.published and mine.scaled is not null
      where ta.section_id = v_section and ta.term_id = v_term;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('term', q.name, 'avg', q.a) order by q.starts_on), '[]'::jsonb) into trend from (
    select t.name, t.starts_on,
      (select round(avg(ss.scaled), 1) from public.section_scaled(e.section_id, t.id) ss
        where ss.student_id = p_student and ss.published and ss.scaled is not null) a
    from public.terms t join public.enrollments e on e.academic_year_id = t.academic_year_id and e.student_id = p_student) q
    where q.a is not null;
  return jsonb_build_object('term_id', v_term, 'subjects', coalesce(subjects, '[]'::jsonb), 'trend', trend);
end $$;
create or replace function public.report_card(p_term uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('student') then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.report_card_for(auth.uid(), p_term); end $$;
create or replace function public.student_overview(p_term uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('student') then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.student_overview_for(auth.uid(), p_term); end $$;
create or replace function public.child_report_card(p_student uuid, p_term uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_parent_of(p_student) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.report_card_for(p_student, p_term); end $$;
create or replace function public.child_overview(p_student uuid, p_term uuid default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_parent_of(p_student) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.student_overview_for(p_student, p_term); end $$;

-- who may call what (explicit, so nothing internal is exposed)
revoke execute on function public.report_card_for(uuid, uuid), public.student_overview_for(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_parent_of(uuid), public.my_children(), public.child_subjects(uuid), public.child_report_card(uuid, uuid), public.child_overview(uuid, uuid) from public, anon;
grant execute on function public.is_parent_of(uuid), public.my_children(), public.child_subjects(uuid), public.child_report_card(uuid, uuid), public.child_overview(uuid, uuid) to authenticated;
grant execute on function public.report_card_for(uuid, uuid), public.student_overview_for(uuid, uuid) to service_role;
