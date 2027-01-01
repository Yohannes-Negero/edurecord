# EduRecord – backend (Stage 1: database and security)

Free stack: Supabase (free plan) for database, login, file storage and one Edge Function; any free static host for the website.

## Set up Supabase (about 10 minutes)
1. Create a project at supabase.com (free plan). Save the database password in a password manager, not in any chat or file.
2. **Authentication > Sign In / Providers**: turn OFF "Allow new users to sign up". (Accounts are created by directors only.)
3. **SQL Editor**: paste and run, in this order, each file from `supabase/migrations/`:
   `..._schema.sql`, `..._rls.sql`, `..._functions.sql`, `..._storage.sql`
4. **Authentication > Users > Add user**: create yourself (tick Auto Confirm User, choose your own strong password).
5. **SQL Editor**: open `supabase/bootstrap_first_director.sql`, put your email and name in, run it once. You are now the first director.
6. Deploy the account function (needs the Supabase CLI: `npm i -g supabase`):
   `supabase login`, `supabase link --project-ref <your-ref>`, `supabase functions deploy admin-users`
7. Send Claude only: the **Project URL** and the **anon / publishable key** (Settings > API). Never the service_role key or database password.

## How it stays secure
- Row level security is on for every table. Roles live in `user_roles`, which no user can write.
- Deactivated users have no active profile, so every policy denies them.
- Students read only their own published results; rank is computed in the database without exposing classmates.
- Teachers write only scores of their own assignments, only while unlocked, only for enrolled students.
- Account creation, password resets and deactivation go through the `admin-users` function, which re-checks the caller is a director.
- The audit log is written by database triggers and cannot be edited.

## Tests
`supabase/tests/security_tests.sh` runs 42 checks (access rules, locking, validation, rank) on a local Postgres. Last run: 42 passed, 0 failed.
Scores: a student's subject total is scaled to 100 using only graded assessments (blank = not graded, never zero).

---
# Stage 2: the website (React + Vite)

## Run it on your computer (optional)
Install Node.js 20+, then in this folder: `npm install`, `npm run dev`, open the address shown. The `.env` file already points at your Supabase project (public values only).

## Put it online for free (Cloudflare Pages)
1. Put this folder in a GitHub repository (do not upload `node_modules`).
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git > pick the repository.
3. Build command: `npm run build`   Output directory: `dist`
4. Environment variables (Settings): `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same values as in `.env`).
5. Deploy. You get an address like `https://edurecord.pages.dev`.
6. In Supabase > Authentication > URL Configuration: set **Site URL** to that address and add `https://YOUR-ADDRESS/reset` to **Redirect URLs**. (Needed for password-reset emails.)
`public/_redirects` and `vercel.json` make page refreshes work on Cloudflare/Netlify and Vercel.

## Notes
- Supabase's built-in email is limited (a few messages per hour on the free plan). Directors can always reset a password from the app (Stage 3); for many reset emails, add a free SMTP provider later.
- Only the public key is ever used in the browser. Security is enforced by the database rules from Stage 1.

---
# Stage 3: director area

## Update steps (do these once)
1. **SQL Editor**: run `supabase/migrations/20261221000400_protect_assignments.sql` (stops anyone deleting an assignment that has scores).
2. **Edge Functions**: deploy `admin-users` (see the earlier guide). Adding people, resetting passwords and deactivating accounts need it.
3. Copy this project over your local folder (or unzip it over the old one). No new `npm install` is needed. If `npm run dev` is running, the page reloads by itself.

## Suggested order for first use
Years & terms (make one year active, one term active) > Sections > Subjects > People (add teachers, then students) > Enrolments > Teaching assignments.

## What the director can do
People (add, edit, search, filter, deactivate, reset password), School setup (years, terms, sections, subjects, enrolments, teaching assignments), Results (publish, unpublish, lock, unlock, per class or all), Announcements, Support inbox, Audit log.
Deleting anything that is in use is blocked, with an explanation.

---
# Stage 4: teacher and student areas
No new SQL and no new installs. Copy the project over your local folder.
- Teacher: dashboard of assigned classes (by term), class page with assessments (add/edit/delete with a warning when scores exist) and a spreadsheet-style score grid (Enter and arrow keys move, cells save automatically, blank means not graded, totals and ratings update as you type, read-only when the director locks the class).
- Student: dashboard (subjects for their grade and stream, average, rank, latest announcements), results per term with assessment breakdown, rating, average and section rank (rank only when every subject is published), and a printable report card.
- Everyone: announcements, support tickets with replies, profile (phone and photo; photos use the private `avatars` storage bucket from the storage migration).
Scoring rule: a subject total is scaled to 100 using only the assessments the student was graded on.

---
# Update: new-item indicators and shortcuts
1. **First** run `supabase/migrations/20261221000600_unread.sql` in the Supabase SQL Editor (adds two "last seen" columns). Do this BEFORE using the new site files, or sign-in cannot read your profile.
2. Then copy the project over your local folder.
- Menu badges and a bell in the top bar: unread announcements (all roles), new support replies (teachers, students), open tickets (directors). Items you have not seen carry a "New" tag. Counts refresh every 45 seconds and when you return to the tab.
- Director dashboard has shortcuts: Assign teachers to classes, Add a teacher, Add a student, Enrol students.

---
# Update: professional design, detailed audit log, bulk enrolment
Do these in order:
1. **SQL Editor**: run `supabase/migrations/20261221000700_audit_details.sql` (adds readable summaries and before/after details to the audit log, and records score changes after publishing).
2. **Edge Functions**: open `admin-users`, replace its code with `supabase/functions/admin-users/index.ts`, Deploy (so account creation, resets and deactivations are logged under the director's name).
3. Copy this project over your local folder. No new `npm install` is needed.
- New look: navy, blue and teal on cool neutrals, Plus Jakarta Sans and Inter fonts, soft shadows, dark sidebar. All colours are tokens at the top of `src/styles.css`.
- Audit log: search, filter by type, and a Details window showing who, when, what, and before/after values.
- Student enrolment: explanation panel and multi-select enrolment (search, select all, enrol many at once).

---
# Update: live dashboards and the Enter scores tab
1. **SQL Editor**: run `supabase/migrations/20261221000800_dashboards.sql` (adds the dashboard data functions for each role).
2. Copy this project over your local folder (no new `npm install`).
- Teacher sidebar: Dashboard, My classes, **Enter scores**, Announcements, Support, My profile. Enter scores = pick term and class, then type into the grid.
- Every dashboard refreshes by itself every 30 seconds and when you return to the tab (look for the green "Live" badge).
- Director: needs-attention strip, results status, scores entered, ratings, average by grade, recent activity.
- Teacher: grading progress, class averages, rating distribution per class.
- Student: scores by subject with the class average marked, progress across terms.

---
# Update: CSV import, exports, auto sign-out, backup, back buttons
Do these in order:
1. **SQL Editor**: run `supabase/migrations/20261221000900_reports_backup.sql`.
2. **Edge Functions**: replace the code of `admin-users` with `supabase/functions/admin-users/index.ts` and Deploy (adds bulk account creation).
3. Copy this project over your local folder (no new `npm install`).
- People > Import from CSV (students or teachers): download the template, fill it in, check every row, create up to 500 accounts, download the one-time passwords.
- People list now shows email and last sign-in.
- Reports & export (director): section results as CSV, all sections as CSV, printable report cards for a whole section (print > Save as PDF). Teachers: CSV and Print/PDF on the score grid.
- Automatic sign-out after 30 minutes without activity (60 second warning). Change IDLE_MS in `src/components/IdleGuard.tsx`.
- Backup (director): one ZIP with every table as CSV, plus accounts with emails and a readable scores sheet. The dashboard reminds you when the last backup is over 30 days old.
- Exports are recorded in the audit log.
- Back links on sub-pages (Import, People and School setup when opened from a dashboard shortcut, forgot/reset password, first-login password change has Sign out).

---
# Update: email notifications
See `EMAIL_SETUP.md` for the step-by-step setup (Resend, secrets, SQL, the `notify` function, password-reset emails).
- Emails go out for: new announcements, support replies, and published results (one email per student listing the subjects).
- Each email is sent once per event (re-clicking cannot send duplicates). People can switch emails off in My profile.
- If email is not configured the app works exactly as before. If Resend's daily limit is reached, the app says so and everyone can still see the item in the portal.

---
# Update: parent accounts and timetables (and deployment)
Run in this order:
1. SQL Editor, file 1 on its own: `supabase/migrations/20261221001100_parent_enums.sql`. Wait for "Success".
2. SQL Editor, file 2: `supabase/migrations/20261221001101_parents.sql`.
3. SQL Editor, file 3: `supabase/migrations/20261221001200_timetable.sql`.
4. Edge Functions: replace `admin-users` and `notify` with the files in `supabase/functions/` and deploy both.
5. Copy this project over your local folder (no new `npm install`).
- Parents: People > Parents (add, link children by student number, CSV import). Parents see only their linked children: dashboard, results and printable report card, timetable, announcements, support. Parents also receive results and announcement emails.
- Timetable: Director > Timetable (School periods, then the weekly grid per section; double-booked teachers or sections are refused). Teachers, students and parents have a Timetable page and a "Today's classes" card.
- Deployment: see DEPLOY.md (GitHub, then Cloudflare). `wrangler.jsonc` is already set up.

---
# Update: professional redesign (no database changes)
Only website files changed. Copy the project over your folder, test with `npm run dev`, then publish:
`git add .`  `git commit -m "Redesign"`  `git push`   (Cloudflare rebuilds automatically).
- Homepage: announcement bar, product showcase, four-portal tour, 12 features, report card showcase, security, FAQ, rich footer.
- Portal: welcome banners, grouped and collapsible menu, breadcrumbs, term chip, avatars, Actions menus, better empty states.
