-- Parent accounts, step 1 of 2: new values. Run this file FIRST and on its own, then run step 2.
alter type public.app_role add value if not exists 'parent';
alter type public.audience_t add value if not exists 'parents';
