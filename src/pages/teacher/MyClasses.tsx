import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Badge, Sel, must, one, secLabel, useList } from "../../components/kit";

const COLORS = ["#2457D6", "#0891B2", "#B7791F", "#475569"];
export default function MyClasses() {
  const terms = useList(() => must(supabase.from("terms").select("id,name,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState("");
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || "";
  const { rows, loading } = useList(async () => termId ? must(supabase.from("teaching_assignments")
    .select("id, subjects(name,code), sections(grade,name,stream,enrollments(count)), result_publications(published_at,locked), assessments(count)").eq("term_id", termId)) : [], [termId]);
  return (
    <>
      <h1 className="ap-h1">My classes</h1>
      <p className="ap-sub">Open a class to set up assessments and enter scores.</p>
      <div className="kt-bar"><Sel label="Term" value={termId} onChange={setTerm} options={terms.rows.map((t: any) => ({ v: t.id, l: `${t.name} (${t.academic_years?.name})${t.is_active ? " · active" : ""}` }))} /></div>
      {loading && <p>Loading…</p>}
      {!loading && rows.length === 0 && <div className="t ap-panel"><p className="ap-empty">You have no classes in this term yet. The director assigns classes to you.</p></div>}
      <div className="cls-grid">
        {rows.map((r: any, i: number) => {
          const p = one(r.result_publications);
          return (
            <Link key={r.id} to={`/app/teacher/scores?class=${r.id}`} className="t cls" style={{ "--acc": COLORS[i % 4] } as CSSProperties}>
              <h3>{r.subjects?.name}</h3><div>{secLabel(r.sections)}</div>
              <div className="meta"><span>{r.sections?.enrollments?.[0]?.count ?? 0} students</span><span>{r.assessments?.[0]?.count ?? 0} assessments</span></div>
              <div className="kt-acts"><Badge kind={p?.published_at ? "ok" : "off"}>{p?.published_at ? "Published" : "Draft"}</Badge>{p?.locked && <Badge kind="lock">Locked</Badge>}</div>
            </Link>);
        })}
      </div>
    </>
  );
}
