create function public.is_member() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles ur join public.profiles p on p.id = ur.user_id where ur.user_id = auth.uid() and p.active) $$;
-- Row level security. Deactivated users have no role, so every policy below denies them.
do $$ declare t text; begin
  foreach t in array array['profiles','user_roles','academic_years','terms','sections','subjects','students','teachers',
    'enrollments','teaching_assignments','assessments','scores','result_publications','announcements','support_tickets','audit_log'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;

-- Supabase projects may not grant table access to the API roles by default, so grant it explicitly.
-- Row level security (below) is what actually limits who can see or change each row.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on public.audit_log from authenticated;
revoke insert, update, delete, truncate on public.user_roles from authenticated;

-- directors manage everything (except the audit log, which is read-only, and roles, which only the Edge Function writes)
do $$ declare t text; begin
  foreach t in array array['profiles','academic_years','terms','sections','subjects','students','teachers',
    'enrollments','teaching_assignments','assessments','scores','result_publications','announcements','support_tickets'] loop
    execute format('create policy director_all on public.%I for all to authenticated using (public.is_director()) with check (public.is_director())', t);
  end loop; end $$;
create policy director_read on public.user_roles for select to authenticated using (public.is_director());
create policy own_role on public.user_roles for select to authenticated using (user_id = auth.uid());
create policy director_read on public.audit_log for select to authenticated using (public.is_director());

-- profiles
create policy own_profile_read on public.profiles for select to authenticated using (id = auth.uid());
create policy own_profile_update on public.profiles for update to authenticated using (id = auth.uid() and active) with check (id = auth.uid());
create policy teacher_reads_students on public.profiles for select to authenticated using (public.teaches_student(id));

-- reference data readable by any active user
create policy read_years on public.academic_years for select to authenticated using (public.is_member());
create policy read_terms on public.terms for select to authenticated using (public.is_member());
create policy read_sections on public.sections for select to authenticated using (public.is_member());
create policy read_subjects on public.subjects for select to authenticated using (public.is_member());

-- students / teachers
create policy own_student on public.students for select to authenticated using (id = auth.uid() and public.has_role('student'));
create policy teacher_students on public.students for select to authenticated using (public.teaches_student(id));
create policy own_teacher on public.teachers for select to authenticated using (id = auth.uid() and public.has_role('teacher'));

-- enrollments and assignments
create policy own_enrollment on public.enrollments for select to authenticated using (student_id = auth.uid() and public.has_role('student'));
create policy teacher_enrollments on public.enrollments for select to authenticated using (public.teaches_section(section_id));
create policy own_assignments on public.teaching_assignments for select to authenticated using (teacher_id = auth.uid() and public.has_role('teacher'));
create policy student_assignments on public.teaching_assignments for select to authenticated using (
  public.has_role('student') and exists (select 1 from public.enrollments e where e.student_id = auth.uid() and e.section_id = teaching_assignments.section_id));

-- assessments
create policy teacher_assessments on public.assessments for all to authenticated
  using (public.teaches_assignment(assignment_id)) with check (public.teaches_assignment(assignment_id) and public.assignment_unlocked(assignment_id));
create policy student_assessments on public.assessments for select to authenticated using (public.assignment_published_for_me(assignment_id));

-- scores
create policy teacher_scores on public.scores for all to authenticated
  using (public.teaches_assignment(public.assessment_assignment(assessment_id)))
  with check (public.teaches_assignment(public.assessment_assignment(assessment_id)));
create policy student_scores on public.scores for select to authenticated
  using (student_id = auth.uid() and public.assignment_published_for_me(public.assessment_assignment(assessment_id)));

-- publication state
create policy teacher_pub on public.result_publications for select to authenticated using (public.teaches_assignment(assignment_id));
create policy student_pub on public.result_publications for select to authenticated using (published_at is not null and public.assignment_published_for_me(assignment_id));

-- announcements
create policy read_announcements on public.announcements for select to authenticated using (
  public.is_member() and (
    audience = 'all'
    or (audience = 'students' and public.has_role('student'))
    or (audience = 'teachers' and public.has_role('teacher'))));

-- support tickets
create policy own_tickets_read on public.support_tickets for select to authenticated using (user_id = auth.uid());
create policy own_tickets_insert on public.support_tickets for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and reply is null and public.is_member());
