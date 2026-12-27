-- Reports, backup and directory helpers.

-- Whole-class report for the director: every student's subjects (with assessment detail), average, rating and rank.
create or replace function public.class_report(p_term uuid, p_section uuid, p_published_only boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare res jsonb;
begin
  if not public.is_director() then raise exception 'Not allowed' using errcode = '42501'; end if;
  with ss as (
    select s.student_id, s.assignment_id, s.published, s.scaled from public.section_scaled(p_section, p_term) s
    where (not p_published_only or s.published)),
  avgs as (select student_id, round(avg(scaled), 1) a from ss where scaled is not null group by student_id),
  ranked as (select student_id, rank() over (order by a desc) r from avgs)
  select jsonb_build_object('size', (select count(*) from public.enrollments where section_id = p_section),
                            'rows', coalesce(jsonb_agg(q.rw order by (q.rw->>'student_no')::int), '[]'::jsonb)) into res
  from (
    select jsonb_build_object('student_no', st.student_no, 'name', p.full_name, 'average', av.a,
      'rating', case when av.a is null then null else public.rating_for(av.a) end, 'rank', rk.r,
      'subjects', (select coalesce(jsonb_agg(jsonb_build_object('subject', sb.name, 'scaled', x.scaled, 'published', x.published,
          'rating', case when x.scaled is null then null else public.rating_for(x.scaled) end,
          'assessments', (select coalesce(jsonb_agg(jsonb_build_object('name', am.name, 'max', am.max_score, 'score', sc.score) order by am.created_at), '[]'::jsonb)
                          from public.assessments am left join public.scores sc on sc.assessment_id = am.id and sc.student_id = e.student_id
                          where am.assignment_id = ta.id)) order by sb.name), '[]'::jsonb)
                   from ss x join public.teaching_assignments ta on ta.id = x.assignment_id join public.subjects sb on sb.id = ta.subject_id
                   where x.student_id = e.student_id)) rw
    from public.enrollments e join public.students st on st.id = e.student_id join public.profiles p on p.id = e.student_id
    left join avgs av on av.student_id = e.student_id left join ranked rk on rk.student_id = e.student_id
    where e.section_id = p_section and p.active) q;
  return res;
end $$;

-- Emails and last sign-in for the People list and the backup (emails live in the auth system, so only this function can read them).
create or replace function public.user_directory(p_ids uuid[]) returns table(id uuid, email text, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_director() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select u.id, u.email::text, u.last_sign_in_at from auth.users u where u.id = any(p_ids);
end $$;

-- Exports and backups are sensitive, so they are written to the audit log.
create or replace function public.record_export(p_what text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_director() or public.has_role('teacher')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.audit_log(actor, action, entity, entity_id, summary, details)
  values (auth.uid(), 'EXPORT', 'export', null, left(p_what, 200), null);
end $$;

create or replace function public.last_backup() returns timestamptz language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_director() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return (select max(created_at) from public.audit_log where entity = 'export' and summary = 'Full backup downloaded');
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.section_scaled(uuid, uuid) from authenticated;
