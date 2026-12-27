import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Page, Sel, must, secLabel, useList } from "../../components/kit";
import { ClassWorkspace } from "./Class";

export default function ScoresPage() {
  const [sp, setSp] = useSearchParams();
  const terms = useList(() => must(supabase.from("terms").select("id,name,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState("");
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || "";
  const classes = useList(async () => termId ? must(supabase.from("teaching_assignments").select("id, subjects(name), sections(grade,name,stream)").eq("term_id", termId)) : [], [termId]);
  const wanted = sp.get("class") || (() => { try { return localStorage.getItem("er-last-class") || ""; } catch { return ""; } })();
  const classId = classes.rows.find((c: any) => c.id === wanted)?.id ?? classes.rows[0]?.id ?? "";
  const pick = (id: string) => { setSp(id ? { class: id } : {}, { replace: true }); try { localStorage.setItem("er-last-class", id); } catch { /* ignore */ } };
  return (
    <Page title="Enter scores" sub="Choose a class, then type scores straight into the grid. Everything saves automatically.">
      <div className="kt-bar">
        <Sel label="Term" value={termId} onChange={(v) => { setTerm(v); setSp({}, { replace: true }); }} options={terms.rows.map((t: any) => ({ v: t.id, l: `${t.name} (${t.academic_years?.name})${t.is_active ? " · active" : ""}` }))} />
        <Sel label="Class" value={classId} onChange={pick} options={classes.rows.map((c: any) => ({ v: c.id, l: `${c.subjects?.name} · ${secLabel(c.sections)}` }))} />
      </div>
      {classes.loading ? <p>Loading…</p> : !classId ? <div className="t ap-panel"><p className="ap-empty">You have no classes in this term yet. The director assigns classes to you.</p></div>
        : <ClassWorkspace key={classId} id={classId} embedded />}
    </Page>
  );
}
