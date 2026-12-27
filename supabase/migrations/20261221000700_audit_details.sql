-- Detailed audit log: every entry gets a readable summary and a record of exactly what changed.
alter table public.audit_log add column if not exists summary text, add column if not exists details jsonb;

create or replace function public.audit_person(u uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from public.profiles where id = u), 'a user') $$;
create or replace function public.audit_section(s uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select 'Grade ' || grade || ' ' || name || coalesce(' ' || initcap(stream::text), '') from public.sections where id = s), 'a section') $$;
create or replace function public.audit_assignment(a uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select sb.name || ' · ' || public.audit_section(ta.section_id) from public.teaching_assignments ta
                   join public.subjects sb on sb.id = ta.subject_id where ta.id = a), 'a class') $$;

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
    else null end;
end $$;

create or replace function public.trg_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb; j jsonb; d jsonb := '{}'::jsonb; k text;
  noise text[] := array['announcements_seen_at','tickets_seen_at','avatar_path','updated_at','created_at'];
begin
  -- account creation and changes made by the account service are logged by that function, with the director as actor
  if auth.uid() is null and tg_table_name in ('profiles','user_roles') then return null; end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  j := coalesce(n, o);
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k <> all(noise) and n->k is distinct from o->k then
        d := d || jsonb_build_object(k, jsonb_build_object('from', o->k, 'to', n->k)); end if;
    end loop;
    if d = '{}'::jsonb then return null; end if;      -- nothing worth recording (for example only "last seen" times)
  else
    d := j - noise;
  end if;
  insert into public.audit_log(actor, action, entity, entity_id, summary, details)
  values (auth.uid(), tg_op, tg_table_name, coalesce(j->>'id', j->>'assignment_id', j->>'user_id'), public.audit_label(tg_table_name, j), d);
  return null; end $$;

-- Score changes are recorded only once results are published (that is when changes matter for integrity).
create or replace function public.trg_audit_score() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.scores; am public.assessments; d jsonb;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if tg_op = 'UPDATE' and old.score = new.score then return null; end if;
  select * into am from public.assessments where id = r.assessment_id;
  if am.id is null then return null; end if;
  if not exists (select 1 from public.result_publications where assignment_id = am.assignment_id and published_at is not null) then return null; end if;
  d := case tg_op when 'UPDATE' then jsonb_build_object('score', jsonb_build_object('from', old.score, 'to', new.score))
                  else jsonb_build_object('score', r.score) end;
  insert into public.audit_log(actor, action, entity, entity_id, summary, details)
  values (auth.uid(), tg_op, 'scores', r.id::text,
          public.audit_person(r.student_id) || ' · ' || am.name || ' · ' || public.audit_assignment(am.assignment_id), d);
  return null; end $$;
drop trigger if exists audit_scores on public.scores;
create trigger audit_scores after insert or update or delete on public.scores for each row execute function public.trg_audit_score();

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.section_scaled(uuid, uuid) from authenticated;
