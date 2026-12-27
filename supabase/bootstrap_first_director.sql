-- Run ONCE in the Supabase SQL editor, after creating the user in Authentication > Users > Add user
-- (tick "Auto Confirm User" and choose your own strong password there - nothing is hardcoded in this project).
-- It refuses to run if a director already exists, so it cannot be abused later.
do $$
declare v_email text := 'CHANGE_ME@your-school.edu';   -- the email you just created
        v_name  text := 'Your Full Name';
        v_id uuid;
begin
  if exists (select 1 from public.user_roles where role = 'director') then
    raise exception 'A director already exists. Create further accounts from the app.'; end if;
  select id into v_id from auth.users where email = lower(v_email);
  if v_id is null then raise exception 'Create the user in Authentication > Users first.'; end if;
  insert into public.profiles(id, full_name, must_change_password) values (v_id, v_name, false);
  insert into public.user_roles(user_id, role) values (v_id, 'director');
end $$;
