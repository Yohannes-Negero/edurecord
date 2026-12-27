-- Fix: users could not finish the forced first-login password change (the profile guard undid it).
create or replace function public.trg_profile_guard() returns trigger language plpgsql security definer set search_path = '' as $$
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
create or replace function public.complete_password_change() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.pw_change', '1', true);
  update public.profiles set must_change_password = false where id = auth.uid();
end $$;
