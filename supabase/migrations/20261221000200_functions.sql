-- Public RPC functions used by the app.
create function public.rating_for(n numeric) returns text language sql immutable as $$
  select case when n >= 90 then 'Excellent' when n >= 80 then 'Very Good' when n >= 70 then 'Good'
              when n >= 60 then 'Satisfactory' when n >= 50 then 'Pass' else 'Fail' end $$;

-- internal: scaled totals for a whole section. Never callable by users (would expose classmates).
create function public.section_scaled(p_section uuid, p_term uuid)
returns table(student_id uuid, assignment_id uuid, published boolean, scaled numeric)
language sql stable security definer set search_path = '' as $$
  select e.student_id, ta.id, (rp.published_at is not null),
    case when coalesce(sum(am.max_score) filter (where sc.score is not null), 0) > 0
         then round(sum(sc.score) / (sum(am.max_score) filter (where sc.score is not null)) * 100, 2) end
  from public.enrollments e
  join public.teaching_assignments ta on ta.section_id = e.section_id and ta.term_id = p_term
  left join public.result_publications rp on rp.assignment_id = ta.id
  left join public.assessments am on am.assignment_id = ta.id
  left join public.scores sc on sc.assessment_id = am.id and sc.student_id = e.student_id
  where e.section_id = p_section
  group by e.student_id, ta.id, rp.published_at $$;

-- the signed-in student's report card: own published results, average, rating and section rank
create function public.report_card(p_term uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_term uuid; v_section uuid; v_all boolean; v_avg numeric; v_rank int; v_size int; v_subjects jsonb;
begin
  if not public.has_role('student') then raise exception 'Not allowed' using errcode = '42501'; end if;
  v_term := coalesce(p_term, (select id from public.terms where is_active limit 1));
  select e.section_id into v_section from public.enrollments e
    join public.sections s on s.id = e.section_id
    join public.terms t on t.academic_year_id = s.academic_year_id
    where e.student_id = auth.uid() and t.id = v_term;
  if v_section is null then
    return jsonb_build_object('term_id', v_term, 'subjects', '[]'::jsonb, 'all_published', false); end if;

  select coalesce(bool_and(rp.published_at is not null), false) into v_all
    from public.teaching_assignments ta left join public.result_publications rp on rp.assignment_id = ta.id
    where ta.section_id = v_section and ta.term_id = v_term;

  select coalesce(jsonb_agg(x order by x->>'subject'), '[]'::jsonb) into v_subjects from (
    select jsonb_build_object('subject', sb.name, 'code', sb.code, 'scaled', ss.scaled,
      'rating', case when ss.scaled is null then null else public.rating_for(ss.scaled) end,
      'assessments', (select coalesce(jsonb_agg(jsonb_build_object('name', am.name, 'max', am.max_score, 'score', sc.score) order by am.created_at), '[]'::jsonb)
                      from public.assessments am left join public.scores sc on sc.assessment_id = am.id and sc.student_id = auth.uid()
                      where am.assignment_id = ta.id)) x
    from public.teaching_assignments ta
    join public.subjects sb on sb.id = ta.subject_id
    join public.section_scaled(v_section, v_term) ss on ss.assignment_id = ta.id and ss.student_id = auth.uid() and ss.published
    where ta.section_id = v_section and ta.term_id = v_term) q;

  select avg(scaled) into v_avg from public.section_scaled(v_section, v_term) where student_id = auth.uid() and published and scaled is not null;
  if v_all and v_avg is not null then
    select count(*) into v_size from public.enrollments where section_id = v_section;
    select 1 + count(*) into v_rank from (
      select student_id, avg(scaled) a from public.section_scaled(v_section, v_term) where scaled is not null group by student_id) o
      where o.a > v_avg;
  end if;
  return jsonb_build_object('term_id', v_term, 'subjects', v_subjects, 'all_published', v_all,
    'average', round(v_avg, 1), 'rating', case when v_avg is null then null else public.rating_for(v_avg) end,
    'rank', v_rank, 'section_size', v_size); end $$;

create function public.director_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_director() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'students', (select count(*) from public.students s join public.profiles p on p.id = s.id where p.active),
    'teachers', (select count(*) from public.teachers t join public.profiles p on p.id = t.id where p.active),
    'sections', (select count(*) from public.sections s join public.academic_years y on y.id = s.academic_year_id where y.is_active),
    'subjects', (select count(*) from public.subjects),
    'per_grade', (select coalesce(jsonb_agg(jsonb_build_object('grade', g, 'students', n) order by g), '[]'::jsonb) from (
        select s.grade g, count(*) n from public.enrollments e join public.sections s on s.id = e.section_id
        join public.academic_years y on y.id = s.academic_year_id and y.is_active group by s.grade) z)); end $$;

-- the user finished the forced password change
create function public.complete_password_change() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.pw_change', '1', true);
  update public.profiles set must_change_password = false where id = auth.uid();
end $$;

-- lock down who can call what
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.section_scaled(uuid, uuid) from authenticated;
