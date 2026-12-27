import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useLive } from "../../lib/live";
import { BarList, Columns, LiveBadge, RATING_COLORS } from "../../components/charts";
import { Icon, Spinner, ErrorBox } from "../../components/ui";
import { Sel, must, useList } from "../../components/kit";
import { TodayPanel } from "../../components/TimetableView";

type Cls = { assignment_id: string; subject: string; section: string; students: number; assessments: number; expected: number; graded: number; avg: number | null; published: boolean; locked: boolean; dist: Record<string, number> };
const pct = (c: Cls) => (c.expected > 0 ? Math.round((c.graded / c.expected) * 100) : 0);

export default function TeacherHome() {
  const { profile } = useAuth();
  const terms = useList(() => must(supabase.from("terms").select("id,name,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState(""); const [pick, setPick] = useState("");
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || "";
  const ann = useList(() => must(supabase.from("announcements").select("id,title,created_at").order("created_at", { ascending: false }).limit(3)));
  const { data, loading, error, updated } = useLive(async () => {
    if (!termId) return [] as Cls[];
    const { data, error } = await supabase.rpc("teacher_overview", { p_term: termId }); if (error) throw error; return (data.classes ?? []) as Cls[];
  }, [termId]);
  const cls = data ?? [];
  const sel = cls.find((c) => c.assignment_id === pick) ?? cls[0];
  const students = cls.reduce((a, c) => a + c.students, 0), assess = cls.reduce((a, c) => a + c.assessments, 0);
  const exp = cls.reduce((a, c) => a + c.expected, 0), gr = cls.reduce((a, c) => a + c.graded, 0);
  const kpi = (label: string, n: string | number, color: string, icon: string) => <div className="t stat" style={{ "--acc": color } as CSSProperties}><span className="stat-i"><Icon n={icon} /></span><div><div className="ap-n">{n}</div><div className="ap-empty">{label}</div></div></div>;
  return (
    <>
      <div className="kt-ph"><div><h1 className="ap-h1" style={{ marginBottom: 6 }}>Hello, {profile!.full_name.split(/\s+/)[0]}</h1><p className="ap-sub" style={{ marginBottom: 0 }}>Your classes and grading progress at a glance.</p></div>
        <div className="kt-acts"><LiveBadge updated={updated} /><Link className="btn btn-c" to="/app/teacher/scores">Enter scores</Link></div></div>
      <div className="kt-bar"><Sel label="Term" value={termId} onChange={(v) => { setTerm(v); setPick(""); }} options={terms.rows.map((t: any) => ({ v: t.id, l: `${t.name} (${t.academic_years?.name})${t.is_active ? " · active" : ""}` }))} /></div>
      <TodayPanel />
      {error && <ErrorBox>{error}</ErrorBox>}
      {loading ? <div className="ap-center"><Spinner /></div> : cls.length === 0 ? <div className="t ap-panel"><p className="ap-empty">You have no classes in this term yet. The director assigns classes to you.</p></div> : (<>
        <div className="ap-tiles">{kpi("Classes", cls.length, "#2457D6", "grid")}{kpi("Students", students, "#0891B2", "home")}{kpi("Assessments", assess, "#B7791F", "book")}{kpi("Scores entered", exp ? Math.round((gr / exp) * 100) + "%" : "–", "#0E8F6E", "cup")}</div>
        <div className="ap-grid2">
          <div className="t ap-panel"><h3>Grading progress<span className="sub">scores entered per class</span></h3>
            <BarList max={100} suffix="%" rows={cls.map((c) => ({ label: `${c.subject} · ${c.section}`, value: pct(c), color: pct(c) >= 100 ? "#0E8F6E" : undefined }))} />
            <div className="kt-actions" style={{ justifyContent: "flex-start" }}>{cls.filter((c) => pct(c) < 100 && !c.locked).slice(0, 1).map((c) => <Link key={c.assignment_id} className="btn btn-w kt-mini" to={`/app/teacher/scores?class=${c.assignment_id}`}>Continue: {c.subject}</Link>)}</div></div>
          <div className="t ap-panel"><h3>Class averages<span className="sub">out of 100</span></h3>
            {cls.some((c) => c.avg !== null) ? <BarList rows={cls.filter((c) => c.avg !== null).map((c) => ({ label: `${c.subject} · ${c.section}`, value: Number(c.avg) }))} /> : <p className="ap-empty">Averages appear once you enter scores.</p>}</div>
        </div>
        <div className="ap-grid2">
          <div className="t ap-panel"><div className="kt-row"><h3>Rating distribution</h3>
            <Sel label="Class" value={sel?.assignment_id ?? ""} onChange={setPick} options={cls.map((c) => ({ v: c.assignment_id, l: `${c.subject} · ${c.section}` }))} /></div>
            {sel && Object.values(sel.dist).some((n) => n > 0) ? <Columns data={Object.entries(sel.dist).map(([label, value]) => ({ label, value, color: RATING_COLORS[label] }))} /> : <p className="ap-empty" style={{ marginTop: 12 }}>No graded students in this class yet.</p>}</div>
          <div className="t ap-panel"><h3>Latest announcements</h3>
            {ann.rows.length === 0 ? <p className="ap-empty">Nothing new.</p> : <ul className="ap-log">{ann.rows.map((a: any) => <li key={a.id}><b>{a.title}</b><time>{new Date(a.created_at).toLocaleDateString()}</time></li>)}</ul>}
            <div className="kt-actions" style={{ justifyContent: "flex-start" }}><Link className="btn btn-w kt-mini" to="/app/announcements">All announcements</Link></div></div>
        </div></>)}
    </>
  );
}
