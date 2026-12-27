import { Link } from "react-router-dom";
import type { CSSProperties } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useLive } from "../../lib/live";
import { useChildren } from "../../lib/children";
import { BarList, Line, LiveBadge } from "../../components/charts";
import { Icon, Spinner, ErrorBox } from "../../components/ui";
import { Sel, must, useList } from "../../components/kit";
import { TodayPanel } from "../../components/TimetableView";

const colorFor = (n: number) => (n >= 80 ? "#0E8F6E" : n >= 70 ? "#2457D6" : n >= 60 ? "#0891B2" : n >= 50 ? "#E8A317" : "#C0341D");
export default function ParentHome() {
  const { profile } = useAuth(); const { children, loading: cl, child, pick } = useChildren();
  const id = child?.student_id;
  const subs = useList(async () => { if (!id) return []; const { data, error } = await supabase.rpc("child_subjects", { p_student: id }); if (error) throw error; return data ?? []; }, [id]);
  const ann = useList(() => must(supabase.from("announcements").select("id,title,created_at").order("created_at", { ascending: false }).limit(3)));
  const { data, loading, error, updated } = useLive(async () => {
    if (!id) return null;
    const [rep, ov] = await Promise.all([supabase.rpc("child_report_card", { p_student: id }), supabase.rpc("child_overview", { p_student: id })]);
    if (rep.error) throw rep.error; if (ov.error) throw ov.error; return { rep: rep.data as any, ov: ov.data as any };
  }, [id]);
  const r = data?.rep, ov = data?.ov;
  const kpi = (label: string, n: string | number, color: string, icon: string) => <div className="t stat" style={{ "--acc": color } as CSSProperties}><span className="stat-i"><Icon n={icon} /></span><div><div className="ap-n">{n}</div><div className="ap-empty">{label}</div></div></div>;
  if (!cl && children.length === 0) return (<><h1 className="ap-h1">Hello, {profile!.full_name.split(/\s+/)[0]}</h1><div className="t ap-panel" style={{ marginTop: 18 }}><p className="ap-empty">No children are linked to your account yet. Please contact the school office so they can link your account to your child.</p></div></>);
  return (
    <>
      <div className="kt-ph"><div><h1 className="ap-h1" style={{ marginBottom: 6 }}>Hello, {profile!.full_name.split(/\s+/)[0]}</h1>
        <p className="ap-sub" style={{ marginBottom: 0 }}>{child ? `${child.full_name}${child.section ? " · " + child.section : ""}` : ""}</p></div>
        <div className="kt-acts"><LiveBadge updated={updated} /><Link className="btn btn-c" to="/app/parent/results">View results</Link></div></div>
      {children.length > 1 && <div className="kt-bar"><Sel label="Child" value={child?.student_id ?? ""} onChange={pick} options={children.map((c) => ({ v: c.student_id, l: c.full_name }))} /></div>}
      {id && <TodayPanel studentId={id} />}
      {error && <ErrorBox>{error}</ErrorBox>}
      {loading || cl ? <div className="ap-center"><Spinner /></div> : (<>
        <div className="ap-tiles">{kpi(`Term average${r?.rating ? " · " + r.rating : ""}`, r?.average ?? "–", "#2457D6", "cup")}
          {kpi(r?.rank ? "Section rank" : "Rank appears when all subjects are published", r?.rank ? `${r.rank}/${r.section_size}` : "–", "#0891B2", "shield")}
          {kpi("Subjects published", r?.subjects?.length ?? 0, "#B7791F", "book")}</div>
        <div className="ap-grid2">
          <div className="t ap-panel"><h3>Scores by subject<span className="sub">the line marks the class average</span></h3>
            {ov?.subjects?.length ? <BarList rows={ov.subjects.map((s: any) => ({ label: s.subject, value: Number(s.scaled), color: colorFor(Number(s.scaled)), marker: s.class_avg === null ? null : Number(s.class_avg) }))} /> : <p className="ap-empty">Scores appear here once results are published.</p>}</div>
          <div className="t ap-panel"><h3>Progress across terms<span className="sub">average out of 100</span></h3>
            {ov?.trend?.length ? <Line points={ov.trend.map((t: any) => ({ label: t.term, value: Number(t.avg) }))} /> : <p className="ap-empty">Term averages will chart here.</p>}</div>
        </div>
        <div className="ap-grid2">
          <div className="t ap-panel"><h3>Subjects</h3>{subs.rows.length === 0 ? <p className="ap-empty">No subjects to show yet.</p> : <ul className="ap-log">{subs.rows.map((s: any) => <li key={s.code}><b>{s.name}</b><span className="ap-empty">{s.code}</span></li>)}</ul>}</div>
          <div className="t ap-panel"><h3>Latest announcements</h3>{ann.rows.length === 0 ? <p className="ap-empty">Nothing new.</p> : <ul className="ap-log">{ann.rows.map((a: any) => <li key={a.id}><b>{a.title}</b><time>{new Date(a.created_at).toLocaleDateString()}</time></li>)}</ul>}
            <div className="kt-actions" style={{ justifyContent: "flex-start" }}><Link className="btn btn-w kt-mini" to="/app/announcements">All announcements</Link></div></div>
        </div></>)}
    </>
  );
}
