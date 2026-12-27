import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { Badge, Page, Sel, Table, errMsg, must, secLabel, sendNotify, useConfirm, useList, useToast } from "../../components/kit";

const one = (x: any) => (Array.isArray(x) ? x[0] : x) ?? null;

export default function Results() {
  const toast = useToast(), confirm = useConfirm();
  const terms = useList(() => must(supabase.from("terms").select("id,name,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState("");
  const [mail, setMail] = useState(true);
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || "";
  const { rows, loading, reload } = useList(async () => termId ? must(supabase.from("teaching_assignments")
    .select("id, teachers(profiles(full_name)), subjects(name), sections(grade,name,stream), result_publications(published_at,locked), assessments(count)").eq("term_id", termId)) : [], [termId]);
  const st = (r: any) => { const p = one(r.result_publications); return { published: !!p?.published_at, locked: !!p?.locked }; };

  const apply = async (ids: string[], patch: { published?: boolean; locked?: boolean }) => {
    const now = new Date().toISOString();
    const recs = rows.filter((r: any) => ids.includes(r.id)).map((r: any) => {
      const s = st(r); const published = patch.published ?? s.published;
      return { assignment_id: r.id, published_at: published ? (one(r.result_publications)?.published_at ?? now) : null, locked: patch.locked ?? s.locked };
    });
    const { error } = await supabase.from("result_publications").upsert(recs, { onConflict: "assignment_id" });
    if (error) toast(errMsg(error), "err"); else {
      toast("Updated"); reload();
      const fresh = rows.filter((r: any) => ids.includes(r.id) && !st(r).published).map((r: any) => r.id);
      if (patch.published === true && mail && fresh.length) void sendNotify({ kind: "results", assignment_ids: fresh }, toast);
    }
  };
  const bulk = async (patch: { published?: boolean; locked?: boolean }, text: string) => {
    if (!(await confirm({ title: "Apply to every class in this term?", text, ok: "Apply" }))) return; await apply(rows.map((r: any) => r.id), patch);
  };
  return (
    <Page title="Results" sub="Publish results so students can see them, and lock them so nothing can change.">
      <div className="kt-bar"><Sel label="Term" value={termId} onChange={setTerm} options={terms.rows.map((t: any) => ({ v: t.id, l: `${t.name} (${t.academic_years?.name})${t.is_active ? " · active" : ""}` }))} />
        <label className="kt-check"><input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} /> Email students when publishing</label>
        <button className="btn btn-w kt-mini" disabled={!rows.length} onClick={() => bulk({ published: true }, "Students will be able to see results for every class below.")}>Publish all</button>
        <button className="btn btn-w kt-mini" disabled={!rows.length} onClick={() => bulk({ locked: true }, "Teachers will no longer be able to change scores in any class below.")}>Lock all</button></div>
      <Table loading={loading} rows={rows} empty="No classes for this term yet. Add teaching assignments under School setup." cols={[
        { h: "Class", r: (r) => <b>{secLabel(r.sections)}</b> }, { h: "Subject", r: (r) => r.subjects?.name }, { h: "Teacher", r: (r) => r.teachers?.profiles?.full_name },
        { h: "Assessments", r: (r) => r.assessments?.[0]?.count ?? 0 },
        { h: "State", r: (r) => { const s = st(r); return <div className="kt-acts"><Badge kind={s.published ? "ok" : "off"}>{s.published ? "Published" : "Draft"}</Badge>{s.locked && <Badge kind="lock">Locked</Badge>}</div>; } },
        { h: "Actions", r: (r) => { const s = st(r); return <div className="kt-acts">
          <button className="btn btn-w kt-mini" onClick={() => apply([r.id], { published: !s.published })}>{s.published ? "Unpublish" : "Publish"}</button>
          <button className="btn btn-w kt-mini" onClick={() => apply([r.id], { locked: !s.locked })}>{s.locked ? "Unlock" : "Lock"}</button></div>; } }]} />
    </Page>
  );
}
