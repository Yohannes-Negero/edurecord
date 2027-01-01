import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Who, Badge, FormModal, Modal, Page, Sel, Table, Tabs, errMsg, must, secLabel, useConfirm, useList, useToast, type FieldDef } from "../../components/kit";

const GRADES = [9, 10, 11, 12].map((g) => ({ v: String(g), l: `Grade ${g}` }));
const STREAMS = [{ v: "natural", l: "Natural Science" }, { v: "social", l: "Social Science" }];
const fmt = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function useDelete(reload: () => void) {
  const toast = useToast(), confirm = useConfirm();
  return async (table: string, id: string, what: string) => {
    if (!(await confirm({ title: `Delete ${what}?`, text: "This cannot be undone. Records that are still in use cannot be deleted.", ok: "Delete", danger: true }))) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) toast(errMsg(error, "delete"), "err"); else { toast("Deleted"); reload(); }
  };
}
const Btn = ({ onClick, children }: { onClick: () => void; children: string }) => <button className="btn btn-w kt-mini" onClick={onClick}>{children}</button>;

/* ---------- academic years and terms ---------- */
function YearsTerms() {
  const toast = useToast();
  const { rows, loading, reload } = useList(() => must(supabase.from("academic_years").select("*, terms(*)").order("starts_on", { ascending: false })));
  const del = useDelete(reload);
  const [m, setM] = useState<{ type: "year" | "term"; item?: any; yearId?: string } | null>(null);
  const setActive = async (table: "academic_years" | "terms", id: string) => {
    const a = await supabase.from(table).update({ is_active: false }).eq("is_active", true);
    const b = a.error ? a : await supabase.from(table).update({ is_active: true }).eq("id", id);
    if (b.error) toast(errMsg(b.error), "err"); else { toast("Active updated"); reload(); }
  };
  const dateOk = (v: Record<string, string>) => (v.ends_on <= v.starts_on ? "The end date must be after the start date." : null);
  const yf: FieldDef[] = [{ k: "name", label: "Name (e.g. 2026/27)", required: true, max: 40 }, { k: "starts_on", label: "Starts on", type: "date", required: true }, { k: "ends_on", label: "Ends on", type: "date", required: true }];
  const tf: FieldDef[] = [{ k: "name", label: "Name (e.g. Term 1)", required: true, max: 40 }, { k: "starts_on", label: "Starts on", type: "date", required: true }, { k: "ends_on", label: "Ends on", type: "date", required: true }];
  const saveRec = (table: string, base: Record<string, unknown>, id?: string) => async (v: Record<string, string>) => {
    const bad = dateOk(v); if (bad) return bad;
    const body = { ...base, name: v.name.trim(), starts_on: v.starts_on, ends_on: v.ends_on };
    const { error } = id ? await supabase.from(table).update(body).eq("id", id) : await supabase.from(table).insert(body);
    if (error) return errMsg(error); toast("Saved"); reload(); return null;
  };
  return (
    <>
      <div className="kt-acts" style={{ marginBottom: 18 }}><button className="btn btn-c" onClick={() => setM({ type: "year" })}>Add academic year</button></div>
      {loading && <p>Loading…</p>}
      {!loading && rows.length === 0 && <div className="t kt-card ap-panel"><p className="ap-empty">No academic years yet. Add one to start (for example 2026/27), then add its terms.</p></div>}
      {rows.map((y: any) => (
        <div key={y.id} className="t kt-card ap-panel">
          <div className="kt-row"><div><h3>{y.name} {y.is_active && <Badge kind="ok">Active</Badge>}</h3><span className="ap-empty">{fmt(y.starts_on)} to {fmt(y.ends_on)}</span></div>
            <div className="kt-acts">{!y.is_active && <Btn onClick={() => setActive("academic_years", y.id)}>Set active</Btn>}
              <Btn onClick={() => setM({ type: "year", item: y })}>Edit</Btn><Btn onClick={() => del("academic_years", y.id, y.name)}>Delete</Btn>
              <button className="btn btn-c kt-mini" onClick={() => setM({ type: "term", yearId: y.id })}>Add term</button></div></div>
          <div className="kt-sub">{(y.terms ?? []).length === 0 ? <span className="ap-empty">No terms yet.</span> :
            [...y.terms].sort((a: any, b: any) => a.starts_on.localeCompare(b.starts_on)).map((t: any) => (
              <div key={t.id} className="kt-row"><span><b>{t.name}</b> · {fmt(t.starts_on)} to {fmt(t.ends_on)} {t.is_active && <Badge kind="ok">Active</Badge>}</span>
                <div className="kt-acts">{!t.is_active && <Btn onClick={() => setActive("terms", t.id)}>Set active</Btn>}
                  <Btn onClick={() => setM({ type: "term", item: t, yearId: y.id })}>Edit</Btn><Btn onClick={() => del("terms", t.id, t.name)}>Delete</Btn></div></div>))}</div>
        </div>))}
      {m?.type === "year" && <FormModal title={m.item ? "Edit academic year" : "Add academic year"} fields={yf} initial={m.item} onSave={saveRec("academic_years", {}, m.item?.id)} onClose={() => setM(null)} />}
      {m?.type === "term" && <FormModal title={m.item ? "Edit term" : "Add term"} fields={tf} initial={m.item} onSave={saveRec("terms", { academic_year_id: m.yearId }, m.item?.id)} onClose={() => setM(null)} />}
    </>
  );
}

/* ---------- sections ---------- */
function Sections() {
  const toast = useToast();
  const years = useList(() => must(supabase.from("academic_years").select("id,name").order("starts_on", { ascending: false })));
  const { rows, loading, reload } = useList(() => must(supabase.from("sections").select("*, academic_years(name), enrollments(count)").order("grade").order("name")));
  const del = useDelete(reload); const [m, setM] = useState<any | "new" | null>(null);
  const fields: FieldDef[] = [
    { k: "academic_year_id", label: "Academic year", type: "select", required: true, options: years.rows.map((y: any) => ({ v: y.id, l: y.name })) },
    { k: "grade", label: "Grade", type: "select", required: true, options: GRADES }, { k: "name", label: "Section name (e.g. A)", required: true, max: 20 },
    { k: "stream", label: "Stream", type: "select", options: STREAMS, required: true, show: (v) => Number(v.grade) >= 11, hint: "Grades 11 and 12 need a stream." }];
  const save = async (v: Record<string, string>) => {
    const body = { academic_year_id: v.academic_year_id, grade: Number(v.grade), name: v.name.trim(), stream: Number(v.grade) >= 11 ? v.stream : null };
    const { error } = m === "new" ? await supabase.from("sections").insert(body) : await supabase.from("sections").update(body).eq("id", m.id);
    if (error) return errMsg(error); toast("Saved"); reload(); return null;
  };
  return (
    <>
      <div className="kt-acts" style={{ marginBottom: 18 }}><button className="btn btn-c" onClick={() => setM("new")}>Add section</button></div>
      <Table loading={loading} rows={rows} empty="No sections yet." cols={[
        { h: "Year", r: (r) => r.academic_years?.name }, { h: "Section", r: (r) => <b>{secLabel(r)}</b> },
        { h: "Students", r: (r) => r.enrollments?.[0]?.count ?? 0 },
        { h: "Actions", r: (r) => <div className="kt-acts"><Btn onClick={() => setM(r)}>Edit</Btn><Btn onClick={() => del("sections", r.id, "this section")}>Delete</Btn></div> }]} />
      {m && <FormModal title={m === "new" ? "Add section" : "Edit section"} fields={fields} initial={m === "new" ? {} : { ...m, grade: String(m.grade), stream: m.stream ?? "" }} onSave={save} onClose={() => setM(null)} />}
    </>
  );
}

/* ---------- subjects ---------- */
function Subjects() {
  const toast = useToast();
  const { rows, loading, reload } = useList(() => must(supabase.from("subjects").select("*").order("grade").order("name")));
  const del = useDelete(reload); const [m, setM] = useState<any | "new" | null>(null);
  const [q, setQ] = useState(""); const [g, setG] = useState("");
  const shown = rows.filter((r: any) => (!g || String(r.grade) === g) && (!q || (r.name + r.code).toLowerCase().includes(q.toLowerCase())));
  const fields: FieldDef[] = [{ k: "code", label: "Code (e.g. MAT11)", required: true, max: 12 }, { k: "name", label: "Name", required: true, max: 80 },
    { k: "grade", label: "Grade", type: "select", required: true, options: GRADES },
    { k: "stream", label: "Stream", type: "select", options: STREAMS, required: true, show: (v) => Number(v.grade) >= 11 }];
  const save = async (v: Record<string, string>) => {
    if (!/^[A-Za-z0-9-]{2,12}$/.test(v.code.trim())) return "The code can use letters, numbers and dashes (2 to 12 characters).";
    const body = { code: v.code.trim().toUpperCase(), name: v.name.trim(), grade: Number(v.grade), stream: Number(v.grade) >= 11 ? v.stream : null };
    const { error } = m === "new" ? await supabase.from("subjects").insert(body) : await supabase.from("subjects").update(body).eq("id", m.id);
    if (error) return errMsg(error); toast("Saved"); reload(); return null;
  };
  return (
    <>
      <div className="kt-bar"><input className="ap-inp" type="search" placeholder="Search subjects…" aria-label="Search subjects" value={q} onChange={(e) => setQ(e.target.value)} />
        <Sel label="Grade" value={g} onChange={setG} all="All grades" options={GRADES} />
        <button className="btn btn-c" onClick={() => setM("new")}>Add subject</button></div>
      <Table loading={loading} rows={shown} empty="No subjects found." cols={[
        { h: "Code", r: (r) => r.code }, { h: "Subject", r: (r) => <b>{r.name}</b> }, { h: "Grade", r: (r) => r.grade },
        { h: "Stream", r: (r) => (r.stream ? (r.stream === "natural" ? "Natural Science" : "Social Science") : "All") },
        { h: "Actions", r: (r) => <div className="kt-acts"><Btn onClick={() => setM(r)}>Edit</Btn><Btn onClick={() => del("subjects", r.id, r.name)}>Delete</Btn></div> }]} />
      {m && <FormModal title={m === "new" ? "Add subject" : "Edit subject"} fields={fields} initial={m === "new" ? {} : { ...m, grade: String(m.grade), stream: m.stream ?? "" }} onSave={save} onClose={() => setM(null)} />}
    </>
  );
}

/* ---------- enrolments ---------- */
function Enrolments() {
  const toast = useToast(), confirm = useConfirm();
  const secs = useList(() => must(supabase.from("sections").select("id,grade,name,stream,academic_year_id,academic_years(name)").order("grade").order("name")));
  const [sec, setSec] = useState(""); const [add, setAdd] = useState(false);
  const cur = secs.rows.find((s: any) => s.id === sec);
  const { rows, loading, reload } = useList(async () => sec ? must(supabase.from("enrollments").select("id, student_id, students(student_no, profiles!students_id_fkey(full_name))").eq("section_id", sec)) : [], [sec]);
  const remove = async (r: any) => {
    if (!(await confirm({ title: "Remove from this section?", danger: true, ok: "Remove", text: `${r.students?.profiles?.full_name} will no longer belong to this section. Scores already entered stay on record but will not appear in class lists.` }))) return;
    const { error } = await supabase.from("enrollments").delete().eq("id", r.id);
    if (error) toast(errMsg(error, "delete"), "err"); else { toast("Removed"); reload(); }
  };
  return (
    <>
      <div className="t ap-panel kt-card"><h3 style={{ fontSize: 20 }}>What is enrolment?</h3>
        <p className="ap-empty" style={{ marginTop: 6 }}>Enrolment puts a student into a section (a class group such as Grade 11 A) for a school year. A student must be enrolled before teachers can grade them, and before they can see their subjects and results. Each student belongs to one section per academic year.</p></div>
      <div className="kt-bar"><Sel label="Section" value={sec} onChange={setSec} all="Choose a section…" options={secs.rows.map((s: any) => ({ v: s.id, l: `${secLabel(s)} (${s.academic_years?.name})` }))} />
        {sec && <button className="btn btn-c" onClick={() => setAdd(true)}>Enrol students</button>}
        {sec && !loading && <span className="kt-badge b-off">{rows.length} enrolled</span>}</div>
      {!sec ? <div className="t ap-panel"><p className="ap-empty">Choose a section to see and manage its students.</p></div> :
        <Table loading={loading} rows={rows} empty="No students in this section yet. Click “Enrol students”." cols={[
          { h: "Student no.", r: (r) => r.students?.student_no }, { h: "Name", r: (r) => <Who name={r.students?.profiles?.full_name ?? "?"} /> },
          { h: "Actions", r: (r) => <Btn onClick={() => remove(r)}>Remove</Btn> }]} />}
      {add && cur && <BulkEnrol section={cur} onClose={() => setAdd(false)} onDone={reload} />}
    </>
  );
}
function BulkEnrol({ section, onClose, onDone }: { section: any; onClose: () => void; onDone: () => void }) {
  const toast = useToast(); const [q, setQ] = useState(""); const [pick, setPick] = useState<Set<string>>(new Set()); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const { rows, loading } = useList(async () => {
    const [all, taken] = await Promise.all([
      must(supabase.from("students").select("id, student_no, profiles!students_id_fkey!inner(full_name,active)").eq("profiles.active", true).order("student_no")),
      must(supabase.from("enrollments").select("student_id").eq("academic_year_id", section.academic_year_id))]);
    const ids = new Set(taken.map((t: any) => t.student_id)); return all.filter((s: any) => !ids.has(s.id));
  });
  const shown = rows.filter((s: any) => !q || (s.profiles.full_name + s.student_no).toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setPick((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const save = async () => {
    if (pick.size === 0) return setErr("Tick at least one student.");
    setBusy(true); setErr("");
    const { error } = await supabase.from("enrollments").insert([...pick].map((student_id) => ({ student_id, section_id: section.id, academic_year_id: section.academic_year_id })));
    setBusy(false); if (error) return setErr(errMsg(error));
    toast(`${pick.size} student${pick.size === 1 ? "" : "s"} enrolled`); onDone(); onClose();
  };
  return (
    <Modal title={`Enrol students in ${secLabel(section)}`} onClose={onClose}>
      <p className="ap-empty" style={{ marginBottom: 12 }}>Showing active students who are not in a section for {section.academic_years?.name} yet.</p>
      <div className="kt-bar"><input className="ap-inp" type="search" placeholder="Search students…" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="btn btn-w kt-mini" onClick={() => setPick(new Set(shown.map((s: any) => s.id)))}>Select all shown</button>
        <button type="button" className="btn btn-w kt-mini" onClick={() => setPick(new Set())}>Clear</button></div>
      <div className="en-list">{loading ? <p>Loading…</p> : shown.length === 0 ? <p className="ap-empty" style={{ padding: 16 }}>No students available. Add students under People first, or they may already be enrolled.</p> :
        shown.map((s: any) => <label key={s.id} className="en-row"><input type="checkbox" checked={pick.has(s.id)} onChange={() => toggle(s.id)} /><span><b>{s.profiles.full_name}</b> <span className="ap-empty">· {s.student_no}</span></span></label>)}</div>
      {err && <div className="ap-err" role="alert" style={{ marginTop: 12 }}>{err}</div>}
      <div className="kt-actions"><button className="btn btn-w" onClick={onClose}>Cancel</button><button className="btn btn-c" disabled={busy} onClick={save}>{pick.size ? `Enrol ${pick.size} selected` : "Enrol"}</button></div>
    </Modal>
  );
}

/* ---------- teaching assignments ---------- */
function Assignments() {
  const toast = useToast(), confirm = useConfirm();
  const terms = useList(() => must(supabase.from("terms").select("id,name,academic_year_id,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState(""); const [add, setAdd] = useState(false);
  const { rows, loading, reload } = useList(async () => {
    let q = supabase.from("teaching_assignments").select("id, teachers(staff_no, profiles(full_name)), subjects(code,name), sections(grade,name,stream), terms(name)");
    if (term) q = q.eq("term_id", term); return must(q);
  }, [term]);
  const cur = terms.rows.find((t: any) => t.id === term);
  const secs = useList(async () => cur ? must(supabase.from("sections").select("id,grade,name,stream").eq("academic_year_id", cur.academic_year_id).order("grade").order("name")) : [], [term]);
  const teachers = useList(() => must(supabase.from("teachers").select("id,staff_no,profiles!inner(full_name,active)").eq("profiles.active", true).order("staff_no")));
  const subs = useList(() => must(supabase.from("subjects").select("id,code,name,grade,stream").order("name")));
  const del = async (r: any) => {
    const c = await supabase.from("assessments").select("id", { count: "exact", head: true }).eq("assignment_id", r.id);
    if ((c.count ?? 0) > 0) return toast(`This assignment already has ${c.count} assessment(s) with scores attached, so it cannot be removed.`, "err");
    if (!(await confirm({ title: "Remove assignment?", danger: true, ok: "Remove", text: "The teacher will no longer teach this subject in this section for this term." }))) return;
    const { error } = await supabase.from("teaching_assignments").delete().eq("id", r.id);
    if (error) toast(errMsg(error, "delete"), "err"); else { toast("Removed"); reload(); }
  };
  const [pick, setPick] = useState({ section: "" });
  const secObj = secs.rows.find((s: any) => s.id === pick.section);
  const subjOpts = subs.rows.filter((s: any) => secObj && s.grade === secObj.grade && (s.stream ?? null) === (secObj.stream ?? null));
  const save = async (v: Record<string, string>) => {
    const { error } = await supabase.from("teaching_assignments").insert({ teacher_id: v.teacher_id, subject_id: v.subject_id, section_id: v.section_id, term_id: term });
    if (error) return errMsg(error); toast("Assignment added"); reload(); return null;
  };
  return (
    <>
      <div className="kt-bar"><Sel label="Term" value={term} onChange={(v) => { setTerm(v); setPick({ section: "" }); }} all="All terms" options={terms.rows.map((t: any) => ({ v: t.id, l: `${t.name} (${t.academic_years?.name})` }))} />
        <button className="btn btn-c" disabled={!term} onClick={() => setAdd(true)} title={term ? "" : "Choose a term first"}>Add assignment</button></div>
      <Table loading={loading} rows={rows} empty="No teaching assignments yet. Choose a term, then add one." cols={[
        { h: "Teacher", r: (r) => <b>{r.teachers?.profiles?.full_name}</b> }, { h: "Subject", r: (r) => `${r.subjects?.name} (${r.subjects?.code})` },
        { h: "Section", r: (r) => secLabel(r.sections) }, { h: "Term", r: (r) => r.terms?.name }, { h: "Actions", r: (r) => <Btn onClick={() => del(r)}>Remove</Btn> }]} />
      {add && <Modal title="Add teaching assignment" onClose={() => setAdd(false)}>
        <AssignForm secs={secs.rows} subjOpts={subjOpts} teachers={teachers.rows} onSection={(s: string) => setPick({ section: s })} onSave={save} onClose={() => setAdd(false)} /></Modal>}
    </>
  );
}
function AssignForm({ secs, subjOpts, teachers, onSection, onSave, onClose }: any) {
  const [v, setV] = useState({ section_id: "", subject_id: "", teacher_id: "" }); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => { e.preventDefault(); if (!v.section_id || !v.subject_id || !v.teacher_id) return setErr("Choose a section, a subject and a teacher.");
    setBusy(true); const m = await onSave(v); setBusy(false); if (m) setErr(m); else onClose(); };
  return (
    <form onSubmit={go}>
      <div className="ap-field"><label htmlFor="a1">Section</label><select id="a1" className="ap-inp" value={v.section_id} onChange={(e) => { setV({ ...v, section_id: e.target.value, subject_id: "" }); onSection(e.target.value); }}>
        <option value="">Select…</option>{secs.map((s: any) => <option key={s.id} value={s.id}>{secLabel(s)}</option>)}</select></div>
      <div className="ap-field"><label htmlFor="a2">Subject</label><select id="a2" className="ap-inp" value={v.subject_id} disabled={!v.section_id} onChange={(e) => setV({ ...v, subject_id: e.target.value })}>
        <option value="">{v.section_id ? "Select…" : "Choose a section first"}</option>{subjOpts.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}</select>
        <small className="ap-hint">Only subjects for that grade and stream are listed.</small></div>
      <div className="ap-field"><label htmlFor="a3">Teacher</label><select id="a3" className="ap-inp" value={v.teacher_id} onChange={(e) => setV({ ...v, teacher_id: e.target.value })}>
        <option value="">Select…</option>{teachers.map((t: any) => <option key={t.id} value={t.id}>{t.staff_no} · {t.profiles.full_name}</option>)}</select></div>
      {err && <div className="ap-err" role="alert">{err}</div>}
      <div className="kt-actions"><button type="button" className="btn btn-w" onClick={onClose}>Cancel</button><button className="btn btn-c" disabled={busy}>Add</button></div>
    </form>
  );
}

export default function Setup() {
  const [sp] = useSearchParams(); const [tab, setTab] = useState(["years", "sections", "subjects", "enrol", "assign"].includes(sp.get("tab") ?? "") ? sp.get("tab")! : "years");
  return (
    <Page title="School setup" sub="Academic years, sections, subjects, enrolments and who teaches what." back={sp.get("tab") ? { to: "/app/director", label: "Dashboard" } : undefined}>
      <Tabs value={tab} onChange={setTab} tabs={[["years", "Years & terms"], ["sections", "Sections"], ["subjects", "Subjects"], ["enrol", "Student enrolment"], ["assign", "Assign teachers to classes"]]} />
      {tab === "years" && <YearsTerms />}{tab === "sections" && <Sections />}{tab === "subjects" && <Subjects />}
      {tab === "enrol" && <Enrolments />}{tab === "assign" && <Assignments />}
    </Page>
  );
}
