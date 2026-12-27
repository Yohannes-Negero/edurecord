#!/bin/bash
# Local test harness: runs the migrations on a throwaway Postgres and checks every security rule.
DB=er; P="su postgres -c"
run(){ $P "psql -X -q -At -d $DB -c \"$1\"" 2>&1; }
as(){ # as <uuid|anon> <sql>
  local role=authenticated sub=$1; [ "$1" = anon ] && { role=anon; sub=; }
  $P "psql -X -q -At -d $DB" <<SQL 2>&1 | tr '\n' ' '
begin; set local role $role; select set_config('request.jwt.claim.sub','$sub',true) \gset
$2;
rollback;
SQL
}
pass=0; fail=0
check(){ # name, actual, expected-substring
  if [[ "$2" == *"$3"* ]]; then pass=$((pass+1)); echo "PASS  $1"; else fail=$((fail+1)); echo "FAIL  $1  -> got: $2"; fi; }
D=00000000-0000-0000-0000-000000000001; T1=00000000-0000-0000-0000-000000000002; T2=00000000-0000-0000-0000-000000000003
S1=00000000-0000-0000-0000-000000000011; S2=00000000-0000-0000-0000-000000000012; S3=00000000-0000-0000-0000-000000000013; S4=00000000-0000-0000-0000-000000000014; P1=00000000-0000-0000-0000-000000000031; P2=00000000-0000-0000-0000-000000000032

$P "psql -X -q -d $DB" <<SQL
insert into auth.users(id,email) values ('$P1','p1@x'),('$P2','p2@x'),('$D','d@x'),('$T1','t1@x'),('$T2','t2@x'),('$S1','s1@x'),('$S2','s2@x'),('$S3','s3@x'),('$S4','s4@x');
insert into profiles(id,full_name) select id,'User '||email from auth.users;
insert into user_roles values ('$P1','parent'),('$P2','parent');
insert into user_roles values ('$D','director'),('$T1','teacher'),('$T2','teacher'),('$S1','student'),('$S2','student'),('$S3','student'),('$S4','student');
insert into teachers(id) values ('$T1'),('$T2'); insert into students(id) values ('$S1'),('$S2'),('$S3'),('$S4');
insert into parent_students(parent_id,student_id,relationship) values ('$P1','$S1','Mother'),('$P2','$S4','Father');
insert into academic_years(id,name,starts_on,ends_on,is_active) values ('a0000000-0000-0000-0000-000000000001','2026/27','2026-09-01','2027-06-30',true);
insert into terms(id,academic_year_id,name,starts_on,ends_on,is_active) values ('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','Term 1','2026-09-01','2026-12-20',true);
insert into sections(id,academic_year_id,grade,name,stream) values ('c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001',11,'A','natural'),('c0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001',11,'B','natural');
insert into subjects(id,code,name,grade,stream) values ('d0000000-0000-0000-0000-000000000001','MAT11','Mathematics',11,'natural'),('d0000000-0000-0000-0000-000000000002','PHY11','Physics',11,'natural');
insert into enrollments(student_id,section_id,academic_year_id) select s,'c0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001' from unnest(array['$S1','$S2','$S3']::uuid[]) s;
insert into enrollments(student_id,section_id,academic_year_id) values ('$S4','c0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001');
insert into teaching_assignments(id,teacher_id,subject_id,section_id,term_id) values
 ('e0000000-0000-0000-0000-000000000001','$T1','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001'),
 ('e0000000-0000-0000-0000-000000000002','$T2','d0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001');
insert into assessments(id,assignment_id,name,max_score) values
 ('f0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Quiz',20),
 ('f0000000-0000-0000-0000-000000000002','e0000000-0000-0000-0000-000000000001','Exam',80),
 ('f0000000-0000-0000-0000-000000000003','e0000000-0000-0000-0000-000000000002','Test',100);
insert into scores(assessment_id,student_id,score) values
 ('f0000000-0000-0000-0000-000000000001','$S1',18),('f0000000-0000-0000-0000-000000000002','$S1',70),
 ('f0000000-0000-0000-0000-000000000001','$S2',10),('f0000000-0000-0000-0000-000000000002','$S2',50),
 ('f0000000-0000-0000-0000-000000000001','$S3',20),('f0000000-0000-0000-0000-000000000002','$S3',75),
 ('f0000000-0000-0000-0000-000000000003','$S1',80),('f0000000-0000-0000-0000-000000000003','$S2',55),('f0000000-0000-0000-0000-000000000003','$S3',90);
SQL
echo "--- 1. students only see their own data"
check "student sees no scores before publishing" "$(as $S1 'select count(*) from scores')" "0"
run "insert into result_publications(assignment_id,published_at) values ('e0000000-0000-0000-0000-000000000001',now())" >/dev/null
check "student sees only own scores once published (2)" "$(as $S1 'select count(*) from scores')" "2"
check "student cannot read a classmate's scores" "$(as $S1 "select count(*) from scores where student_id='$S2'")" "0"
check "student sees only own profile" "$(as $S1 'select count(*) from profiles')" "1"
check "student cannot read other students' rows" "$(as $S1 'select count(*) from students')" "1"
check "student cannot call the classmate-exposing function" "$(as $S1 "select count(*) from section_scaled('c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001')")" "permission denied"
check "student cannot read the audit log" "$(as $S1 'select count(*) from audit_log')" "0"
echo "--- 2. teachers only touch their own, unlocked classes"
check "teacher updates a score in own class" "$(as $T1 "update scores set score=19 where assessment_id='f0000000-0000-0000-0000-000000000001' and student_id='$S1'")" ""
check "teacher cannot change another teacher's scores (0 rows)" "$(as $T1 "with u as (update scores set score=1 where assessment_id='f0000000-0000-0000-0000-000000000003' returning 1) select count(*) from u")" "0"
check "teacher cannot add assessments to an unassigned class" "$(as $T1 "insert into assessments(assignment_id,name,max_score) values ('e0000000-0000-0000-0000-000000000002','Hack',1)")" "ERROR"
run "update result_publications set locked=true where assignment_id='e0000000-0000-0000-0000-000000000001'" >/dev/null
check "teacher blocked once the class is locked" "$(as $T1 "update scores set score=5 where assessment_id='f0000000-0000-0000-0000-000000000001'")" "locked"
check "teacher cannot delete an assessment in a locked class" "$(as $T1 "delete from assessments where id='f0000000-0000-0000-0000-000000000001'")" "locked"
check "teacher sees only students in assigned sections" "$(as $T1 'select count(*) from students')" "3"
echo "--- 3. only directors manage accounts and roles"
check "student cannot write roles" "$(as $S1 "insert into user_roles values ('$S1','director')")" "permission denied"
check "teacher cannot create profiles" "$(as $T1 "insert into profiles(id,full_name) values (gen_random_uuid(),'Evil')")" "row-level security"
check "user cannot change own active/name (silently kept)" "$(as $S1 "update profiles set active=false, full_name='Hacked' where id='$S1'; select active, full_name from profiles")" "t|User s1@x"
check "user can change own phone" "$(as $S1 "update profiles set phone='+251911000000' where id='$S1'; select phone from profiles")" "+251911000000"
check "director cannot deactivate themself" "$(as $D "update profiles set active=false where id='$D'")" "cannot deactivate"
check "director can read the audit log" "$(as $D 'select count(*)>0 from audit_log')" "t"
check "audit log cannot be edited" "$(as $D "delete from audit_log")" "permission denied"
check "user cannot clear the password flag directly" "$(as $S2 "update profiles set must_change_password=false where id='$S2'; select must_change_password from profiles")" "t"
check "complete_password_change clears the flag" "$(as $S1 "select complete_password_change(); select must_change_password from profiles")" "f"
check "user can mark announcements as seen" "$(as $S3 "update profiles set announcements_seen_at=now()+interval '1 day' where id='$S3'; select announcements_seen_at > now() from profiles")" "t"
check "seen-time updates are not logged" "$(run "select count(*) from audit_log where details ? 'announcements_seen_at'")" "0"
check "director rename is audited with who, summary, before and after" "$(as $D "update profiles set full_name='Renamed Person' where id='$S3'; select actor='$D', summary, details->'full_name'->>'from', details->'full_name'->>'to' from audit_log where entity='profiles' order by id desc limit 1")" "t|Renamed Person|User s3@x|Renamed Person"
echo "--- 4. signed-out requests return nothing"
for t in profiles scores assessments announcements subjects; do check "anon blocked on $t" "$(as anon "select count(*) from $t")" "permission denied"; done
check "anon cannot call report_card" "$(as anon 'select report_card()')" "permission denied"
echo "--- 5. validation rules"
run "update result_publications set locked=false where assignment_id='e0000000-0000-0000-0000-000000000001'" >/dev/null
check "score above maximum is rejected" "$(as $T1 "update scores set score=25 where assessment_id='f0000000-0000-0000-0000-000000000001' and student_id='$S1'")" "above the maximum"
check "assessment maximums cannot exceed 100" "$(as $T1 "insert into assessments(assignment_id,name,max_score) values ('e0000000-0000-0000-0000-000000000001','Extra',5)")" "cannot exceed 100"
check "student must be enrolled in the section" "$(as $T1 "insert into scores(assessment_id,student_id,score) values ('f0000000-0000-0000-0000-000000000001','$S4',5)")" "not enrolled"
check "enrolment check also fires for directors" "$(as $D "insert into scores(assessment_id,student_id,score) values ('f0000000-0000-0000-0000-000000000001','$S4',5)")" "not enrolled"
check "grade 11 section needs a stream" "$(run "insert into sections(academic_year_id,grade,name) values ('a0000000-0000-0000-0000-000000000001',11,'Z')")" "stream_rule"
check "grade 9 section cannot have a stream" "$(run "insert into sections(academic_year_id,grade,name,stream) values ('a0000000-0000-0000-0000-000000000001',9,'Z','natural')")" "stream_rule"
check "duplicate subject name+grade+stream rejected" "$(run "insert into subjects(code,name,grade,stream) values ('MAT-X','mathematics',11,'natural')")" "subjects_unique_name"
check "subject must match the section's grade" "$(run "insert into subjects(id,code,name,grade) values ('d0000000-0000-0000-0000-000000000009','ENG9','English',9); insert into teaching_assignments(teacher_id,subject_id,section_id,term_id) values ('$T1','d0000000-0000-0000-0000-000000000009','c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001')")" "does not match"
check "records in use cannot be deleted" "$(as $D "delete from sections where id='c0000000-0000-0000-0000-000000000001'")" "violates foreign key"
check "assignment with assessments cannot be deleted" "$(as $D "delete from teaching_assignments where id='e0000000-0000-0000-0000-000000000001'")" "cannot be removed"
check "score changes are audited once results are published" "$(as $D "update scores set score=11 where assessment_id='f0000000-0000-0000-0000-000000000001' and student_id='$S1'; select summary, details->'score'->>'from', details->'score'->>'to' from audit_log where entity='scores' order by id desc limit 1" )" "|18.00|11.00"
check "audit records a TEACHER's change under the teacher's name" "$(as $T1 "update assessments set name='Quiz 1' where id='f0000000-0000-0000-0000-000000000001'; reset role; select actor='$T1', summary from audit_log order by id desc limit 1")" "t|Quiz 1"
check "audit records a STUDENT's change under the student's name" "$(as $S1 "update profiles set phone='+251911000000' where id='$S1'; reset role; select actor='$S1', details->'phone'->>'to' from audit_log order by id desc limit 1")" "t|+251911000000"
echo "--- 6. report card, average and rank"
check "no rank until every subject is published" "$(as $S1 "select report_card()->>'rank' is null")" "t"
run "insert into result_publications(assignment_id,published_at) values ('e0000000-0000-0000-0000-000000000002',now()) on conflict (assignment_id) do update set published_at=now()" >/dev/null
check "S1 rank is 2 of 3" "$(as $S1 "select report_card()->>'rank', report_card()->>'section_size', report_card()->>'average', report_card()->>'rating'")" "2|3|84.0|Very Good"
check "report card lists both subjects" "$(as $S1 "select jsonb_array_length(report_card()->'subjects')")" "2"
check "report card is student-only" "$(as $T1 'select report_card()')" "Not allowed"
check "director stats work" "$(as $D "select director_stats()->>'students'")" "4"
echo "--- 6b. dashboard data"
check "teacher overview: own class, 3 students, avg and distribution" "$(as $T1 "select o->'classes'->0->>'students', o->'classes'->0->>'assessments', o->'classes'->0->>'graded', o->'classes'->0->'dist'->>'Excellent' from (select teacher_overview() o) x")" "3|2|6|"
check "teacher cannot read the director overview" "$(as $T1 'select director_overview()')" "Not allowed"
check "student cannot read the teacher overview" "$(as $S1 'select teacher_overview()')" "Not allowed"
check "director overview counts classes and grading" "$(as $D "select o->'classes'->>'total', o->'classes'->>'published', o->'grading'->>'graded' from (select director_overview() o) x")" "2|2|"
check "student overview shows own subjects only" "$(as $S1 "select jsonb_array_length(o->'subjects'), o->'subjects'->0->>'class_avg' is null from (select student_overview() o) x")" "2|"
echo "--- 6c. reports, exports and backup"
check "class report ranks students and lists subjects" "$(as $D "select o->'rows'->0->>'name', o->'rows'->0->>'rank', jsonb_array_length(o->'rows'->0->'subjects'), o->>'size' from (select class_report('b0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001') o) x")" "|2|3"
check "teacher cannot read the class report" "$(as $T1 "select class_report('b0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001')")" "Not allowed"
check "student cannot read the class report" "$(as $S1 "select class_report('b0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001')")" "Not allowed"
check "director can read emails, teacher cannot" "$(as $D "select email from user_directory(array['$S1']::uuid[])")" "s1@x"
check "teacher blocked from the user directory" "$(as $T1 "select email from user_directory(array['$S1']::uuid[])")" "Not allowed"
check "student cannot record an export" "$(as $S1 "select record_export('x')")" "Not allowed"
check "export is audited and last_backup finds a backup" "$(as $D "select record_export('Full backup downloaded'); select last_backup() is not null, (select count(*) from audit_log where action='EXPORT')")" "t|1"
echo "--- 6d. email notifications"
check "users can switch their own email notifications off" "$(as $S1 "update profiles set email_notifications=false where id='$S1'; select email_notifications from profiles")" "f"
check "email lookup is not available to signed-in users" "$(as $D "select * from service_emails(array['$S1']::uuid[])")" "permission denied"
check "notification log is invisible to signed-in users" "$(as $D "select count(*) from notifications_sent")" "permission denied"
echo "--- 6e. parent accounts"
check "parent sees their child's report card" "$(as $P1 "select child_report_card('$S1', 'b0000000-0000-0000-0000-000000000001')->>'average'")" "84.0"
check "parent report card equals the student's own" "$(as $P1 "select child_report_card('$S1')->>'rank'")" "2"
check "parent cannot read another family's child" "$(as $P1 "select child_report_card('$S2')")" "Not allowed"
check "parent cannot read a child they are not linked to (S4)" "$(as $P1 "select child_overview('$S4')")" "Not allowed"
check "parent lists only their own children" "$(as $P1 "select count(*), min(full_name) from my_children()")" "1|User s1@x"
check "other parent sees only their child" "$(as $P2 "select count(*), min(full_name) from my_children()")" "1|User s4@x"
check "parent cannot read scores directly" "$(as $P1 "select count(*) from scores")" "0"
check "parent cannot read student profiles directly" "$(as $P1 "select count(*) from profiles where id='$S1'")" "0"
check "parent cannot use the internal function" "$(as $P1 "select report_card_for('$S1')")" "permission denied"
check "parent cannot call student-only functions" "$(as $P1 "select report_card()")" "Not allowed"
check "student cannot use parent functions" "$(as $S1 "select child_report_card('$S1')")" "Not allowed"
check "parent cannot link themselves to a child" "$(as $P1 "insert into parent_students(parent_id,student_id) values ('$P1','$S2')")" "row-level security"
check "only parent accounts can be linked" "$(as $D "insert into parent_students(parent_id,student_id) values ('$T1','$S2')")" "not a parent account"
check "student overview still works through the wrapper" "$(as $S1 "select jsonb_array_length(student_overview()->'subjects')")" "2"
run "insert into announcements(title,body,audience,author_id) values ('For parents','x','parents','$D')" >/dev/null
check "parent sees parents-only announcement" "$(as $P1 "select count(*) from announcements where audience='parents'")" "1"
check "student does not see parents-only announcement" "$(as $S1 "select count(*) from announcements where audience='parents'")" "0"
echo "--- 6f. timetables"
run "insert into periods(id,label,starts_at,ends_at,position,is_break) values ('a1000000-0000-0000-0000-000000000001','Period 1','08:00','08:45',1,false),('a1000000-0000-0000-0000-000000000002','Break','09:30','09:50',2,true),('a1000000-0000-0000-0000-000000000003','Period 2','09:50','10:35',3,false)" >/dev/null
run "insert into teaching_assignments(id,teacher_id,subject_id,section_id,term_id) values ('e0000000-0000-0000-0000-000000000003','$T1','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001')" >/dev/null
M=e0000000-0000-0000-0000-000000000001; PH=e0000000-0000-0000-0000-000000000002; MB=e0000000-0000-0000-0000-000000000003
run "insert into timetable_slots(assignment_id,weekday,period_id,room) values ('$M',1,'a1000000-0000-0000-0000-000000000001','Room 12'),('$PH',1,'a1000000-0000-0000-0000-000000000003','Lab 1')" >/dev/null
check "a teacher cannot be in two sections at the same time" "$(as $D "insert into timetable_slots(assignment_id,weekday,period_id) values ('$MB',1,'a1000000-0000-0000-0000-000000000001')")" "slot_teacher_clash"
check "a section cannot have two lessons at the same time" "$(as $D "insert into timetable_slots(assignment_id,weekday,period_id) values ('$PH',1,'a1000000-0000-0000-0000-000000000001')")" "slot_section_clash"
check "lessons cannot be placed in a break" "$(as $D "insert into timetable_slots(assignment_id,weekday,period_id) values ('$M',2,'a1000000-0000-0000-0000-000000000002')")" "break period"
check "a free slot can be filled" "$(as $D "insert into timetable_slots(assignment_id,weekday,period_id) values ('$MB',2,'a1000000-0000-0000-0000-000000000001'); select count(*) from timetable_slots")" "3"
check "student sees their own section's timetable (2 lessons)" "$(as $S1 "select jsonb_array_length(my_timetable()->'slots'), my_timetable()->'slots'->0->>'teacher' is not null")" "2|t"
check "student in another section sees only theirs (none)" "$(as $S4 "select jsonb_array_length(my_timetable()->'slots')")" "0"
check "teacher sees only their own lessons" "$(as $T2 "select jsonb_array_length(my_timetable()->'slots'), my_timetable()->'slots'->0->>'subject'")" "1|Physics"
check "parent sees their child's timetable" "$(as $P1 "select jsonb_array_length(my_timetable(null, '$S1')->'slots')")" "2"
check "parent cannot see another child's timetable" "$(as $P1 "select my_timetable(null, '$S4')")" "Not allowed"
check "director has no personal timetable" "$(as $D "select my_timetable()")" "Not allowed"
check "student cannot edit the timetable" "$(as $S1 "insert into timetable_slots(assignment_id,weekday,period_id) values ('$M',3,'a1000000-0000-0000-0000-000000000001')")" "row-level security"
check "timetable changes are audited with readable text" "$(as $D "insert into timetable_slots(assignment_id,weekday,period_id) values ('$M',4,'a1000000-0000-0000-0000-000000000001'); select summary from audit_log where entity='timetable_slots' order by id desc limit 1")" "Thu · Period 1"
echo "--- 7. deactivated users lose all access"
run "update profiles set active=false where id='$T1'" >/dev/null
check "deactivated teacher sees no assessments" "$(as $T1 'select count(*) from assessments')" "0"
check "deactivated teacher cannot read subjects" "$(as $T1 'select count(*) from subjects')" "0"
echo; echo "RESULT: $pass passed, $fail failed"
