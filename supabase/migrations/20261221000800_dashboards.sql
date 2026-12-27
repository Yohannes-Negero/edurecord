-- Dashboard data for each role. Each function checks the caller's role and returns only what that role may see.

create or replace function public.teacher_overview(p_term uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; r jsonb;
begin
  if not public.has_role('teacher') then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  select coalesce(jsonb_agg(x order by x->>'subject', x->>'section'), '[]'::jsonb) into r from (
    select jsonb_build_object(
      'assignment_id', ta.id, 'subject', sb.name, 'section', public.audit_section(ta.section_id),
      'students', st.n, 'assessments', am.n, 'expected', st.n * am.n, 'graded', gr.n, 'avg', av.a,
      'published', rp.published_at is not null, 'locked', coalesce(rp.locked, false),
      'dist', jsonb_build_object('Excellent', d.ex, 'Very Good', d.vg, 'Good', d.gd, 'Satisfactory', d.sa, 'Pass', d.pa, 'Fail', d.fa)) x
    from public.teaching_assignments ta
    join public.subjects sb on sb.id = ta.subject_id
    left join public.result_publications rp on rp.assignment_id = ta.id
    cross join lateral (select count(*)::int n from public.enrollments e join public.profiles p on p.id = e.student_id
                        where e.section_id = ta.section_id and p.active) st
    cross join lateral (select count(*)::int n from public.assessments a where a.assignment_id = ta.id) am
    cross join lateral (select count(*)::int n from public.scores s join public.assessments a on a.id = s.assessment_id
                        join public.enrollments e on e.student_id = s.student_id and e.section_id = ta.section_id
                        join public.profiles p on p.id = s.student_id and p.active where a.assignment_id = ta.id) gr
    cross join lateral (select round(avg(ss.scaled), 1) a from public.section_scaled(ta.section_id, ta.term_id) ss
                        where ss.assignment_id = ta.id and ss.scaled is not null) av
    cross join lateral (select count(*) filter (where ss.scaled >= 90)::int ex,
                               count(*) filter (where ss.scaled >= 80 and ss.scaled < 90)::int vg,
                               count(*) filter (where ss.scaled >= 70 and ss.scaled < 80)::int gd,
                               count(*) filter (where ss.scaled >= 60 and ss.scaled < 70)::int sa,
                               count(*) filter (where ss.scaled >= 50 and ss.scaled < 60)::int pa,
                               count(*) filter (where ss.scaled < 50)::int fa
                        from public.section_scaled(ta.section_id, ta.term_id) ss where ss.assignment_id = ta.id and ss.scaled is not null) d
    where ta.teacher_id = auth.uid() and ta.term_id = v_term) q;
  return jsonb_build_object('term_id', v_term, 'classes', r);
end $$;

create or replace function public.director_overview(p_term uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; v_year uuid; classes jsonb; grading jsonb; dist jsonb; by_grade jsonb;
begin
  if not public.is_director() then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  v_year := (select academic_year_id from public.terms where id = v_term);

  select jsonb_build_object('total', count(*), 'published', count(*) filter (where rp.published_at is not null),
                            'locked', count(*) filter (where rp.locked)) into classes
    from public.teaching_assignments ta left join public.result_publications rp on rp.assignment_id = ta.id where ta.term_id = v_term;

  select jsonb_build_object('expected', coalesce(sum(st.n * am.n), 0), 'graded', coalesce(sum(gr.n), 0)) into grading
    from public.teaching_assignments ta
    cross join lateral (select count(*)::int n from public.enrollments e join public.profiles p on p.id = e.student_id where e.section_id = ta.section_id and p.active) st
    cross join lateral (select count(*)::int n from public.assessments a where a.assignment_id = ta.id) am
    cross join lateral (select count(*)::int n from public.scores s join public.assessments a on a.id = s.assessment_id
                        join public.enrollments e on e.student_id = s.student_id and e.section_id = ta.section_id
                        where a.assignment_id = ta.id) gr
    where ta.term_id = v_term;

  with pub as (
    select sc.grade g, ss.scaled from public.sections sc
    cross join lateral public.section_scaled(sc.id, v_term) ss
    join public.result_publications rp on rp.assignment_id = ss.assignment_id and rp.published_at is not null
    where sc.academic_year_id = v_year and ss.scaled is not null)
  select jsonb_build_object('Excellent', count(*) filter (where scaled >= 90), 'Very Good', count(*) filter (where scaled >= 80 and scaled < 90),
           'Good', count(*) filter (where scaled >= 70 and scaled < 80), 'Satisfactory', count(*) filter (where scaled >= 60 and scaled < 70),
           'Pass', count(*) filter (where scaled >= 50 and scaled < 60), 'Fail', count(*) filter (where scaled < 50)),
         (select coalesce(jsonb_agg(jsonb_build_object('grade', g, 'avg', a) order by g), '[]'::jsonb)
            from (select g, round(avg(scaled), 1) a from pub group by g) z)
    into dist, by_grade from pub;

  return jsonb_build_object('term_id', v_term, 'classes', classes, 'grading', grading, 'dist', dist, 'by_grade', coalesce(by_grade, '[]'::jsonb),
    'unenrolled', (select count(*) from public.students s join public.profiles p on p.id = s.id and p.active
                   where not exists (select 1 from public.enrollments e where e.student_id = s.id and e.academic_year_id = v_year)),
    'sections_without_teacher', (select count(*) from public.sections s where s.academic_year_id = v_year
                   and not exists (select 1 from public.teaching_assignments ta where ta.section_id = s.id and ta.term_id = v_term)),
    'open_tickets', (select count(*) from public.support_tickets where status = 'open'));
end $$;

create or replace function public.student_overview(p_term uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; v_section uuid; v_size int; subjects jsonb; trend jsonb;
begin
  if not public.has_role('student') then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  select e.section_id into v_section from public.enrollments e
    join public.sections s on s.id = e.section_id join public.terms t on t.academic_year_id = s.academic_year_id
    where e.student_id = auth.uid() and t.id = v_term;
  if v_section is not null then
    select count(*) into v_size from public.enrollments where section_id = v_section;
    select coalesce(jsonb_agg(jsonb_build_object('subject', sb.name, 'scaled', mine.scaled,
             'class_avg', case when v_size >= 5 then (select round(avg(o.scaled), 1) from public.section_scaled(v_section, v_term) o
                                                      where o.assignment_id = ta.id and o.scaled is not null) end) order by sb.name), '[]'::jsonb)
      into subjects
      from public.teaching_assignments ta join public.subjects sb on sb.id = ta.subject_id
      join public.section_scaled(v_section, v_term) mine on mine.assignment_id = ta.id and mine.student_id = auth.uid() and mine.published and mine.scaled is not null
      where ta.section_id = v_section and ta.term_id = v_term;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('term', q.name, 'avg', q.a) order by q.starts_on), '[]'::jsonb) into trend from (
    select t.name, t.starts_on,
      (select round(avg(ss.scaled), 1) from public.section_scaled(e.section_id, t.id) ss
        where ss.student_id = auth.uid() and ss.published and ss.scaled is not null) a
    from public.terms t join public.enrollments e on e.academic_year_id = t.academic_year_id and e.student_id = auth.uid()) q
    where q.a is not null;
  return jsonb_build_object('term_id', v_term, 'subjects', coalesce(subjects, '[]'::jsonb), 'trend', trend);
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.section_scaled(uuid, uuid) from authenticated;
