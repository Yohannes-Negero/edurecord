-- Stage 3: deleting a teaching assignment must never silently erase its assessments and scores.
create function public.trg_protect_assignment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.assessments where assignment_id = old.id) then
    raise exception 'This assignment has assessments and scores and cannot be removed'; end if;
  return old; end $$;
revoke execute on function public.trg_protect_assignment() from public, anon;
create trigger protect_assignment before delete on public.teaching_assignments for each row execute function public.trg_protect_assignment();
