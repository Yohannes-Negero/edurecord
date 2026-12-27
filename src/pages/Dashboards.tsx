import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { useLive } from "../lib/live";
import { BarList, Columns, Donut, LiveBadge, Meter, RATING_COLORS } from "../components/charts";
import { Icon, ErrorBox, Spinner } from "../components/ui";
import { ENT, VERB } from "./director/Audit";

type Stats = { students: number; teachers: number; sections: number; subjects: number; per_grade: { grade: number; students: number }[] };
type Ov = { classes: { total: number; published: number; locked: number }; grading: { expected: number; graded: number }; dist: Record<string, number> | null; by_grade: { grade: number; avg: number }[]; unenrolled: number; sections_without_teacher: number; open_tickets: number };
type Log = { id: number; action: string; entity: string; summary: string | null; created_at: string };

export function DirectorHome() {
  const { profile } = useAuth();
  const { data, loading, error, updated } = useLive(async () => {
    const [s, o, l, b] = await Promise.all([supabase.rpc("director_stats"), supabase.rpc("director_overview"),
      supabase.from("audit_log").select("id,action,entity,summary,created_at").order("created_at", { ascending: false }).limit(6), supabase.rpc("last_backup")]);
    if (s.error) throw s.error; if (o.error) throw o.error;
    return { stats: s.data as Stats, ov: o.data as Ov, log: (l.data ?? []) as Log[], backup: (b.data ?? null) as string | null };
  });
  const st = data?.stats, ov = data?.ov;
  const tiles = st ? ([["Students", st.students, "#2457D6", "book"], ["Teachers", st.teachers, "#0891B2", "home"], ["Sections", st.sections, "#B7791F", "grid"], ["Subjects", st.subjects, "#475569", "cup"]] as const) : [];
  const attention = ov ? [
    { n: ov.open_tickets, text: "open support tickets", to: "/app/director/support" },
    { n: ov.unenrolled, text: "students not enrolled in a section", to: "/app/director/setup?tab=enrol" },
    { n: ov.sections_without_teacher, text: "sections with no teachers assigned", to: "/app/director/setup?tab=assign" },
    { n: ov.classes.total - ov.classes.published, text: "classes with unpublished results", to: "/app/director/results" },
    { n: !data!.backup || Date.now() - new Date(data!.backup).getTime() > 30 * 86400000 ? 1 : 0, mark: "!", text: "No backup in the last 30 days. Back up now", to: "/app/director/backup" },
  ].filter((a) => a.n > 0) : [];
  const dist = ov?.dist ?? {}; const distTotal = Object.values(dist).reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="kt-ph"><div><h1 className="ap-h1" style={{ marginBottom: 6 }}>Hello, {profile!.full_name.split(/\s+/)[0]}</h1><p className="ap-sub" style={{ marginBottom: 0 }}>Here is your school at a glance.</p></div>
        <div className="kt-acts"><LiveBadge updated={updated} /></div></div>
      <div className="kt-acts" style={{ marginBottom: 22 }}>
        <Link className="btn btn-c" to="/app/director/setup?tab=assign">Assign teachers to classes</Link>
        <Link className="btn btn-w" to="/app/director/people?kind=teacher">Add a teacher</Link>
        <Link className="btn btn-w" to="/app/director/people?kind=student">Add a student</Link>
        <Link className="btn btn-w" to="/app/director/setup?tab=enrol">Enrol students</Link>
      </div>
      {loading && <div className="ap-center"><Spinner /></div>}
      {error && <ErrorBox>Could not load the dashboard. Check that the database setup finished.</ErrorBox>}
      {st && ov && <>
        <div className="att-row" aria-label="Needs attention">{attention.length === 0 ? <span className="att ok"><Icon n="ok" />Nothing needs your attention right now</span>
          : attention.map((a) => <Link key={a.text} className="att" to={a.to}><b>{"mark" in a ? a.mark : a.n}</b>{a.text}</Link>)}</div>
        <div className="ap-tiles">{tiles.map(([l, n, c, ic]) => <div key={l} className="t stat" style={{ "--acc": c } as CSSProperties}><span className="stat-i"><Icon n={ic} /></span><div><div className="ap-n">{n}</div><div className="ap-empty">{l}</div></div></div>)}</div>
        <div className="ap-grid3">
          <div className="t ap-panel"><h3>Students per grade</h3>{st.per_grade.length === 0 ? <p className="ap-empty">No enrolments yet.</p> : <Columns data={st.per_grade.map((g) => ({ label: "Grade " + g.grade, value: g.students }))} />}</div>
          <div className="t ap-panel"><h3>Results status<span className="sub">this term</span></h3>
            {ov.classes.total === 0 ? <p className="ap-empty">No classes assigned yet.</p> : <Donut center={`${ov.classes.published}/${ov.classes.total}`} sub="published" parts={[
              { label: "Locked", value: ov.classes.locked, color: "#0E8F6E" }, { label: "Published", value: ov.classes.published - ov.classes.locked, color: "#2457D6" }, { label: "Draft", value: ov.classes.total - ov.classes.published, color: "#CBD5E1" }]} />}</div>
          <div className="t ap-panel"><h3>Scores entered<span className="sub">this term</span></h3>
            {ov.grading.expected === 0 ? <p className="ap-empty">Assessments have not been set up yet.</p> : <Meter value={ov.grading.graded} max={ov.grading.expected} label={`${ov.grading.graded} of ${ov.grading.expected} scores entered`} />}</div>
        </div>
        <div className="ap-grid2">
          <div className="t ap-panel"><h3>Ratings in published results</h3>{distTotal === 0 ? <p className="ap-empty">Appears once results are published.</p> :
            <Columns data={Object.entries(dist).map(([label, value]) => ({ label, value, color: RATING_COLORS[label] }))} />}</div>
          <div className="t ap-panel"><h3>Average score by grade<span className="sub">published results</span></h3>{ov.by_grade.length === 0 ? <p className="ap-empty">Appears once results are published.</p> :
            <BarList rows={ov.by_grade.map((g) => ({ label: "Grade " + g.grade, value: Number(g.avg) }))} />}</div>
        </div>
        <div className="t ap-panel"><div className="kt-row"><h3>Recent activity</h3><Link className="btn btn-w kt-mini" to="/app/director/audit">Open audit log</Link></div>
          {(data?.log.length ?? 0) === 0 ? <p className="ap-empty">Nothing yet. Changes made in the system appear here.</p> :
            <ul className="ap-log">{data!.log.map((x) => <li key={x.id}><span><b>{VERB[x.action] ?? x.action} {ENT[x.entity] ?? x.entity.replace(/_/g, " ")}</b>{x.summary && <span className="ap-empty"> · {x.summary}</span>}</span><time>{new Date(x.created_at).toLocaleString()}</time></li>)}</ul>}</div>
      </>}
    </>
  );
}
