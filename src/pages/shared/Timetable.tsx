import { useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useChildren } from "../../lib/children";
import { TimetableView } from "../../components/TimetableView";
import { Icon } from "../../components/ui";
import { Page, Sel, must, useList } from "../../components/kit";

function TimetablePage({ studentId, who }: { studentId?: string; who: string }) {
  const terms = useList(() => must(supabase.from("terms").select("id,name,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState("");
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || "";
  const tt = useList(async () => { if (!termId) return []; const { data, error } = await supabase.rpc("my_timetable", { p_term: termId, p_student: studentId ?? null }); if (error) throw error; return [data]; }, [termId, studentId]);
  const d = tt.rows[0]; const t = terms.rows.find((x: any) => x.id === termId);
  return (
    <Page title="Timetable" sub={who} actions={<button className="btn btn-w noprint" disabled={!d?.periods?.length} onClick={() => window.print()}><Icon n="print" />Print</button>}>
      <div className="print-only"><h2>Timetable · {who}</h2><p>{t?.name} · {t?.academic_years?.name}</p></div>
      <div className="kt-bar"><Sel label="Term" value={termId} onChange={setTerm} options={terms.rows.map((x: any) => ({ v: x.id, l: `${x.name} (${x.academic_years?.name})${x.is_active ? " · active" : ""}` }))} /></div>
      {tt.loading ? <p>Loading…</p> : <TimetableView periods={d?.periods ?? []} slots={d?.slots ?? []} />}
    </Page>
  );
}
export function MyTimetable() { const { profile, role } = useAuth(); return <TimetablePage who={role === "teacher" ? "Your teaching schedule" : `${profile!.full_name}’s weekly timetable`} />; }
export function ParentTimetable() {
  const { children, loading, child, pick } = useChildren();
  if (!loading && !child) return <div className="t ap-panel"><p className="ap-empty">No children are linked to your account yet.</p><Link className="btn btn-w kt-mini" to="/app/parent">Back</Link></div>;
  return (<>{children.length > 1 && <div className="kt-bar noprint"><Sel label="Child" value={child?.student_id ?? ""} onChange={pick} options={children.map((c) => ({ v: c.student_id, l: c.full_name }))} /></div>}
    {child && <TimetablePage key={child.student_id} studentId={child.student_id} who={`${child.full_name}’s weekly timetable`} />}</>);
}
