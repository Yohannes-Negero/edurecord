import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { download, stamp, toCsv } from "../../lib/csv";
import { Icon } from "../../components/ui";
import { Badge, FormModal, Page, Table, errMsg, must, one, rate, rateKind, secLabel, useConfirm, useList, useToast } from "../../components/kit";

type St = "saving" | "saved" | "error";
const num = (t: string) => Number(t.trim().replace(",", "."));

export default function ClassPage() {
  const { id } = useParams();
  return <ClassWorkspace key={id} id={id ?? ""} />;
}

export function ClassWorkspace({ id, embedded }: { id: string; embedded?: boolean }) {
  const toast = useToast(), confirm = useConfirm();
  const info = useList(() => must(supabase.from("teaching_assignments").select("id, subjects(name,code), sections(id,grade,name,stream), terms(name), result_publications(published_at,locked)").eq("id", id)), [id]);
  const a0 = info.rows[0]; const secId = a0?.sections?.id as string | undefined;
  const ass = useList(() => must(supabase.from("assessments").select("*").eq("assignment_id", id).order("created_at")), [id]);
  const stu = useList(async () => secId ? (await must(supabase.from("enrollments").select("student_id, students(student_no, profiles!students_id_fkey!inner(full_name,active))").eq("section_id", secId)))
    .filter((e: any) => e.students?.profiles?.active).sort((x: any, y: any) => x.students.student_no - y.students.student_no) : [], [secId]);
  const sc = useList(async () => ass.rows.length ? must(supabase.from("scores").select("assessment_id,student_id,score").in("assessment_id", ass.rows.map((x: any) => x.id))) : [], [ass.rows]);

  const [vals, setVals] = useState<Record<string, string>>({}); const saved = useRef<Record<string, string>>({});
  const [stat, setStat] = useState<Record<string, St>>({}); const [bad, setBad] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState<any | "new" | null>(null); const [assOpenState, setAssOpen] = useState<boolean | null>(null);
  useEffect(() => {
    const m: Record<string, string> = {}; sc.rows.forEach((r: any) => { m[`${r.assessment_id}:${r.student_id}`] = String(Number(r.score)); });
    saved.current = { ...m }; setVals(m); setStat({}); setBad({});
  }, [sc.rows]);

  const pub = one(a0?.result_publications); const locked = !!pub?.locked;
  const assOpen = assOpenState ?? (!ass.loading && ass.rows.length === 0);
  const maxSum = ass.rows.reduce((s: number, x: any) => s + Number(x.max_score), 0);

  const commit = async (a: any, sid: string) => {
    const key = `${a.id}:${sid}`; const t = (vals[key] ?? "").trim();
    if (t === (saved.current[key] ?? "")) { setBad((b) => ({ ...b, [key]: false })); return; }
    if (t !== "") { const n = num(t); if (!isFinite(n) || n < 0 || n > Number(a.max_score)) { setBad((b) => ({ ...b, [key]: true })); return; } }
    setBad((b) => ({ ...b, [key]: false })); setStat((s) => ({ ...s, [key]: "saving" }));
    const { error } = t === ""
      ? await supabase.from("scores").delete().eq("assessment_id", a.id).eq("student_id", sid)
      : await supabase.from("scores").upsert({ assessment_id: a.id, student_id: sid, score: num(t) }, { onConflict: "assessment_id,student_id" });
    if (error) { setStat((s) => ({ ...s, [key]: "error" })); toast(errMsg(error), "err"); return; }
    if (t === "") delete saved.current[key]; else saved.current[key] = String(num(t));
    setStat((s) => ({ ...s, [key]: "saved" }));
  };
  const move = (r: number, c: number) => { const el = document.getElementById(`c-${r}-${c}`) as HTMLInputElement | null; if (el) { el.focus(); el.select(); } };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    const el = e.currentTarget;
    if (e.key === "Enter") { e.preventDefault(); move(r + (e.shiftKey ? -1 : 1), c); }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(r + 1, c); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(r - 1, c); }
    else if (e.key === "ArrowLeft" && el.selectionStart === 0 && el.selectionEnd === 0) { e.preventDefault(); move(r, c - 1); }
    else if (e.key === "ArrowRight" && el.selectionStart === el.value.length) { e.preventDefault(); move(r, c + 1); }
  };

  const totals = useMemo(() => {
    const out: Record<string, { got: number; of: number } | null> = {};
    stu.rows.forEach((s: any) => {
      let got = 0, of = 0;
      ass.rows.forEach((a: any) => { const t = (vals[`${a.id}:${s.student_id}`] ?? "").trim(); if (t === "") return; const n = num(t); if (isFinite(n) && n >= 0 && n <= Number(a.max_score)) { got += n; of += Number(a.max_score); } });
      out[s.student_id] = of > 0 ? { got, of } : null;
    });
    return out;
  }, [vals, stu.rows, ass.rows]);
  const exportCsv = () => {
    const head = ["Student no.", "Name", ...ass.rows.map((a: any) => `${a.name} (out of ${Number(a.max_score)})`), "Total (of 100)", "Rating"];
    const body = stu.rows.map((s: any) => { const t = totals[s.student_id], pct = t ? (t.got / t.of) * 100 : null;
      return [s.students.student_no, s.students.profiles.full_name, ...ass.rows.map((a: any) => vals[`${a.id}:${s.student_id}`] ?? ""), pct === null ? "" : pct.toFixed(1), pct === null ? "" : rate(pct)]; });
    download(`scores-${(a0?.subjects?.name ?? "class").replace(/\W+/g, "-")}-${stamp()}.csv`, toCsv([head, ...body]));
    void supabase.rpc("record_export", { p_what: `Class scores exported: ${a0?.subjects?.name} · ${secLabel(a0?.sections)}` });
  };
  const printGrid = () => { void supabase.rpc("record_export", { p_what: `Class scores printed: ${a0?.subjects?.name} · ${secLabel(a0?.sections)}` }); window.print(); };
  const nSaving = Object.values(stat).filter((x) => x === "saving").length, nErr = Object.values(stat).filter((x) => x === "error").length + Object.values(bad).filter(Boolean).length;

  const saveAssessment = async (v: Record<string, string>) => {
    const n = num(v.max_score);
    if (!isFinite(n) || n <= 0 || n > 100) return "The maximum must be a number between 1 and 100.";
    const body = { name: v.name.trim(), max_score: n };
    const { error } = form === "new" ? await supabase.from("assessments").insert({ ...body, assignment_id: id }) : await supabase.from("assessments").update(body).eq("id", form.id);
    if (error) return errMsg(error); toast("Saved"); ass.reload(); return null;
  };
  const delAssessment = async (a: any) => {
    const c = await supabase.from("scores").select("id", { count: "exact", head: true }).eq("assessment_id", a.id);
    const n = c.count ?? 0;
    if (!(await confirm({ title: `Delete “${a.name}”?`, danger: true, ok: "Delete", text: n > 0 ? `${n} score${n === 1 ? "" : "s"} entered for this assessment will be permanently erased.` : "No scores have been entered for it yet." }))) return;
    const { error } = await supabase.from("assessments").delete().eq("id", a.id);
    if (error) toast(errMsg(error, "delete"), "err"); else { toast("Deleted"); ass.reload(); }
  };

  if (!info.loading && !a0) return <Page title="Class not found" sub="This class does not exist or is not yours."><Link className="btn btn-w" to="/app/teacher">Back to my classes</Link></Page>;
  const badges = <>{pub?.published_at ? <Badge kind="ok">Published</Badge> : <Badge kind="off">Draft</Badge>}{locked && <Badge kind="lock">Locked</Badge>}</>;
  const body = (<>
      <div className="print-only"><h2>{a0?.subjects?.name} · {a0 ? secLabel(a0.sections) : ""}</h2><p>{a0?.terms?.name} · printed {new Date().toLocaleDateString()}</p></div>
      {locked && <div className="banner">Results for this class are locked by the director. Scores can no longer be changed.</div>}
      {!locked && pub?.published_at && <div className="banner">Results are published. Students see any change you make.</div>}

      <details className="t ap-panel kt-card ap-det" open={assOpen}>
        <summary onClick={(e) => { e.preventDefault(); setAssOpen(!assOpen); }}>Assessments <span className="kt-badge b-off">{ass.rows.length} · total {maxSum} of 100</span></summary>
        <div className="kt-row"><span className="ap-empty">Add, edit or remove the assessments for this class.</span><div className="kt-acts">
          <button className="btn btn-c kt-mini" disabled={locked} onClick={() => setForm("new")}>Add assessment</button></div></div>
        <div style={{ marginTop: 14 }}><Table loading={ass.loading} rows={ass.rows} empty="No assessments yet. Add one (for example Quiz 1, out of 10) to start entering scores." cols={[
          { h: "Name", r: (r) => <b>{r.name}</b> }, { h: "Out of", r: (r) => Number(r.max_score) },
          { h: "Actions", r: (r) => <div className="kt-acts"><button className="btn btn-w kt-mini" disabled={locked} onClick={() => setForm(r)}>Edit</button>
            <button className="btn btn-w kt-mini" disabled={locked} onClick={() => delAssessment(r)}>Delete</button></div> }]} /></div>
        {maxSum < 100 && ass.rows.length > 0 && <p className="ap-empty" style={{ marginTop: 10 }}>Tip: the maximums can add up to at most 100. Percentages are calculated from the assessments each student has been graded on.</p>}
      </details>

      <div className="kt-row" style={{ marginBottom: 12 }}><h2 style={{ fontSize: 28 }}>Scores</h2>
        <div className="kt-acts"><button className="btn btn-w kt-mini" disabled={!stu.rows.length || !ass.rows.length} onClick={exportCsv}><Icon n="download" />CSV</button><button className="btn btn-w kt-mini" disabled={!stu.rows.length || !ass.rows.length} onClick={printGrid}><Icon n="print" />Print / PDF</button><span className="sg-status" aria-live="polite">{nSaving > 0 ? "Saving…" : nErr > 0 ? <Badge kind="lock">{nErr} need attention</Badge> : <Badge kind="ok">All changes saved</Badge>}</span></div></div>
      {ass.rows.length === 0 ? <div className="t ap-panel"><p className="ap-empty">Add an assessment above to show the score grid.</p></div>
        : stu.loading ? <p>Loading students…</p>
        : stu.rows.length === 0 ? <div className="t ap-panel"><p className="ap-empty">No active students are enrolled in this section yet.</p></div>
        : (<>
          <p className="ap-empty" style={{ marginBottom: 10 }}>Click a cell and type. Enter moves down, arrow keys move around. Leave a cell blank if the student was not graded (blank is not zero).</p>
          <div className="sg-wrap"><table className="sg"><thead><tr><th className="nm">Student</th>
            {ass.rows.map((a: any) => <th key={a.id}>{a.name}<small>out of {Number(a.max_score)}</small></th>)}<th>Total<small>of 100</small></th><th>Rating</th></tr></thead>
            <tbody>{stu.rows.map((s: any, r: number) => {
              const t = totals[s.student_id]; const pct = t ? (t.got / t.of) * 100 : null;
              return (<tr key={s.student_id}><td className="nm">{s.students.profiles.full_name}</td>
                {ass.rows.map((a: any, c: number) => { const key = `${a.id}:${s.student_id}`;
                  return <td key={a.id}><input id={`c-${r}-${c}`} inputMode="decimal" disabled={locked} aria-label={`${s.students.profiles.full_name}, ${a.name}`}
                    className={bad[key] ? "bad" : stat[key] === "saved" ? "sv" : ""} value={vals[key] ?? ""}
                    onChange={(e) => { setVals((v) => ({ ...v, [key]: e.target.value })); setStat((x) => { const n = { ...x }; delete n[key]; return n; }); }}
                    onBlur={() => void commit(a, s.student_id)} onFocus={(e) => e.currentTarget.select()} onKeyDown={(e) => onKey(e, r, c)} /></td>; })}
                <td className="tot">{pct === null ? "–" : pct.toFixed(1)}</td>
                <td className="tot">{pct === null ? "–" : <Badge kind={rateKind(pct)}>{rate(pct)}</Badge>}</td></tr>);
            })}</tbody></table></div></>)}
      {form && <FormModal title={form === "new" ? "Add assessment" : "Edit assessment"} onSave={saveAssessment} onClose={() => setForm(null)}
        initial={form === "new" ? {} : { name: form.name, max_score: String(Number(form.max_score)) }}
        fields={[{ k: "name", label: "Name (e.g. Quiz 1)", required: true, max: 60 }, { k: "max_score", label: "Out of (maximum score)", required: true, hint: `Up to ${100 - maxSum + (form === "new" ? 0 : Number(form.max_score))} more points available.` }]} />}
  </>);
  if (embedded) return (<>
    <div className="kt-row" style={{ marginBottom: 18 }}><h2 style={{ fontSize: 26 }}>{a0?.subjects?.name} <span className="ap-empty" style={{ fontWeight: 500, fontSize: 17 }}>· {a0 ? secLabel(a0.sections) : ""} · {a0?.terms?.name}</span></h2><div className="kt-acts">{badges}</div></div>
    {body}</>);
  return (
    <Page title={a0 ? `${a0.subjects?.name}` : "Class"} sub={a0 ? `${secLabel(a0.sections)} · ${a0.terms?.name}` : ""}
      actions={<><Link className="btn btn-w kt-mini" to="/app/teacher/classes">← My classes</Link>{badges}</>}>
      {body}
    </Page>
  );
}
