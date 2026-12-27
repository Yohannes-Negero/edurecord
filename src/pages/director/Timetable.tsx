import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { Icon } from "../../components/ui";
import { Badge, FormModal, Modal, Page, Sel, Table, Tabs, errMsg, must, secLabel, useConfirm, useList, useToast } from "../../components/kit";
import { DAYS } from "../../components/TimetableView";

const clash = (e: any) => { const m = String(e?.message ?? "");
  return m.includes("slot_teacher_clash") ? "This teacher already has another class at that time." : m.includes("slot_section_clash") ? "This section already has a class at that time." : errMsg(e); };
const hm = (t: string) => t.slice(0, 5);

function Periods() {
  const toast = useToast(), confirm = useConfirm();
  const { rows, loading, reload } = useList(() => must(supabase.from("periods").select("*").order("position")));
  const [m, setM] = useState<any | "new" | null>(null);
  const save = async (v: Record<string, string>) => {
    const pos = Number(v.position); if (!Number.isInteger(pos) || pos < 1 || pos > 20) return "The order must be a whole number from 1 to 20.";
    if (v.ends_at <= v.starts_at) return "The end time must be after the start time.";
    const body = { label: v.label.trim(), position: pos, starts_at: v.starts_at, ends_at: v.ends_at, is_break: v.kind === "break" };
    const { error } = m === "new" ? await supabase.from("periods").insert(body) : await supabase.from("periods").update(body).eq("id", m.id);
    if (error) return String(error.message).includes("periods_position_key") ? "Another period already uses that order number." : errMsg(error);
    toast("Saved"); reload(); return null;
  };
  const del = async (r: any) => {
    if (!(await confirm({ title: `Delete “${r.label}”?`, danger: true, ok: "Delete", text: "Lessons placed in this period must be removed first." }))) return;
    const { error } = await supabase.from("periods").delete().eq("id", r.id); if (error) toast(errMsg(error, "delete"), "err"); else { toast("Deleted"); reload(); }
  };
  const typical = async () => {
    const d: [string, string, string, boolean][] = [["Period 1", "08:00", "08:45", false], ["Period 2", "08:45", "09:30", false], ["Break", "09:30", "09:50", true], ["Period 3", "09:50", "10:35", false], ["Period 4", "10:35", "11:20", false], ["Lunch", "11:20", "12:00", true], ["Period 5", "12:00", "12:45", false], ["Period 6", "12:45", "13:30", false]];
    const { error } = await supabase.from("periods").insert(d.map(([label, starts_at, ends_at, is_break], i) => ({ label, starts_at, ends_at, is_break, position: i + 1 })));
    if (error) toast(errMsg(error), "err"); else { toast("Typical school day added. Edit the times to match your school."); reload(); }
  };
  return (<>
    <div className="kt-acts" style={{ marginBottom: 16 }}><button className="btn btn-c" onClick={() => setM("new")}>Add a period</button>
      {rows.length === 0 && !loading && <button className="btn btn-w" onClick={() => void typical()}>Add a typical school day</button>}</div>
    <Table loading={loading} rows={rows} empty="No periods yet. Add them, or start with a typical school day." cols={[
      { h: "Order", r: (r) => r.position }, { h: "Period", r: (r) => <b>{r.label}</b> }, { h: "Time", r: (r) => `${hm(r.starts_at)}–${hm(r.ends_at)}` },
      { h: "Type", r: (r) => <Badge kind={r.is_break ? "warn" : "ok"}>{r.is_break ? "Break" : "Class period"}</Badge> },
      { h: "Actions", r: (r) => <div className="kt-acts"><button className="btn btn-w kt-mini" onClick={() => setM(r)}>Edit</button><button className="btn btn-w kt-mini" onClick={() => void del(r)}>Delete</button></div> }]} />
    {m && <FormModal title={m === "new" ? "Add a period" : "Edit period"} onClose={() => setM(null)} onSave={save}
      initial={m === "new" ? { kind: "class", position: String((rows[rows.length - 1]?.position ?? 0) + 1) } : { label: m.label, position: String(m.position), starts_at: hm(m.starts_at), ends_at: hm(m.ends_at), kind: m.is_break ? "break" : "class" }}
      fields={[{ k: "label", label: "Name (e.g. Period 1, Break)", required: true, max: 30 }, { k: "position", label: "Order in the day", required: true }, { k: "starts_at", label: "Starts", type: "time", required: true }, { k: "ends_at", label: "Ends", type: "time", required: true },
        { k: "kind", label: "Type", type: "select", required: true, options: [{ v: "class", l: "Class period" }, { v: "break", l: "Break (no lessons)" }] }]} />}
  </>);
}

function Grid() {
  const toast = useToast();
  const terms = useList(() => must(supabase.from("terms").select("id,name,academic_year_id,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState(""); const [section, setSection] = useState(""); const [sat, setSat] = useState(false); const [cell, setCell] = useState<{ day: number; period: any; slot?: any } | null>(null);
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || ""; const t = terms.rows.find((x: any) => x.id === termId);
  const secs = useList(async () => t ? must(supabase.from("sections").select("id,grade,name,stream").eq("academic_year_id", t.academic_year_id).order("grade").order("name")) : [], [t?.academic_year_id]);
  const secId = secs.rows.find((s: any) => s.id === section)?.id ?? secs.rows[0]?.id ?? ""; const sec = secs.rows.find((s: any) => s.id === secId);
  const periods = useList(() => must(supabase.from("periods").select("*").order("position")));
  const slots = useList(async () => termId && secId ? must(supabase.from("timetable_slots").select("id,weekday,period_id,room,assignment_id,teaching_assignments(subjects(name),teachers(profiles(full_name)))").eq("term_id", termId).eq("section_id", secId)) : [], [termId, secId]);
  const assigns = useList(async () => termId && secId ? must(supabase.from("teaching_assignments").select("id,subjects(name),teachers(profiles(full_name))").eq("term_id", termId).eq("section_id", secId)) : [], [termId, secId]);
  const days = sat ? 6 : 5;
  return (<>
    <div className="kt-bar">
      <Sel label="Term" value={termId} onChange={(v) => { setTerm(v); setSection(""); }} options={terms.rows.map((x: any) => ({ v: x.id, l: `${x.name} (${x.academic_years?.name})${x.is_active ? " · active" : ""}` }))} />
      <Sel label="Section" value={secId} onChange={setSection} options={secs.rows.map((s: any) => ({ v: s.id, l: secLabel(s) }))} />
      <label className="kt-check"><input type="checkbox" checked={sat} onChange={(e) => setSat(e.target.checked)} /> Include Saturday</label>
      <button className="btn btn-w kt-mini" onClick={() => window.print()}><Icon n="print" />Print</button></div>
    <div className="print-only"><h2>Timetable · {sec ? secLabel(sec) : ""}</h2><p>{t?.name} · {t?.academic_years?.name}</p></div>
    {periods.rows.length === 0 ? <div className="t ap-panel"><p className="ap-empty">First add the school periods on the “School periods” tab.</p></div>
      : assigns.rows.length === 0 && !assigns.loading ? <div className="t ap-panel"><p className="ap-empty">This section has no subjects with teachers for this term yet. Assign teachers first under School setup.</p></div> :
      <div className="tt-wrap"><table className="tt"><thead><tr><th>Period</th>{DAYS.slice(0, days).map((d) => <th key={d}>{d}</th>)}</tr></thead>
        <tbody>{periods.rows.map((p: any) => p.is_break
          ? <tr key={p.id} className="tt-break"><td colSpan={days + 1}>{p.label} · {hm(p.starts_at)}–{hm(p.ends_at)}</td></tr>
          : <tr key={p.id}><th scope="row"><b>{p.label}</b><small>{hm(p.starts_at)}–{hm(p.ends_at)}</small></th>
            {DAYS.slice(0, days).map((d, i) => { const s = slots.rows.find((x: any) => x.weekday === i + 1 && x.period_id === p.id);
              return <td key={d}><button className={s ? "tt-c tt-btn" : "tt-add"} aria-label={`${d} ${p.label}`} onClick={() => setCell({ day: i + 1, period: p, slot: s })}>
                {s ? <><b>{s.teaching_assignments?.subjects?.name}</b><span>{s.teaching_assignments?.teachers?.profiles?.full_name}</span>{s.room && <em>{s.room}</em>}</> : "+"}</button></td>; })}</tr>)}</tbody></table></div>}
    {cell && <SlotModal cell={cell} assigns={assigns.rows} onClose={() => setCell(null)} onDone={() => { slots.reload(); }} toast={toast} />}
  </>);
}

function SlotModal({ cell, assigns, onClose, onDone, toast }: { cell: { day: number; period: any; slot?: any }; assigns: any[]; onClose: () => void; onDone: () => void; toast: (m: string, k?: "ok" | "err") => void }) {
  const [a, setA] = useState(cell.slot?.assignment_id ?? ""); const [room, setRoom] = useState(cell.slot?.room ?? ""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!a) return setErr("Choose a subject and teacher."); setBusy(true); setErr("");
    const body = { assignment_id: a, room: room.trim() || null };
    const { error } = cell.slot ? await supabase.from("timetable_slots").update(body).eq("id", cell.slot.id) : await supabase.from("timetable_slots").insert({ ...body, weekday: cell.day, period_id: cell.period.id });
    setBusy(false); if (error) return setErr(clash(error)); toast("Timetable updated"); onDone(); onClose();
  };
  const remove = async () => { setBusy(true); const { error } = await supabase.from("timetable_slots").delete().eq("id", cell.slot.id); setBusy(false); if (error) return setErr(errMsg(error, "delete")); toast("Removed"); onDone(); onClose(); };
  return (
    <Modal title={`${DAYS[cell.day - 1]} · ${cell.period.label}`} onClose={onClose} small>
      <div className="ap-field"><label htmlFor="sl-a">Subject and teacher</label>
        <select id="sl-a" className="ap-inp" value={a} onChange={(e) => setA(e.target.value)}><option value="">Select…</option>{assigns.map((x: any) => <option key={x.id} value={x.id}>{x.subjects?.name} · {x.teachers?.profiles?.full_name}</option>)}</select></div>
      <div className="ap-field"><label htmlFor="sl-r">Room (optional)</label><input id="sl-r" className="ap-inp" maxLength={30} value={room} onChange={(e) => setRoom(e.target.value)} /></div>
      {err && <div className="ap-err" role="alert">{err}</div>}
      <div className="kt-actions">{cell.slot && <button className="btn btn-w" disabled={busy} onClick={() => void remove()}>Remove lesson</button>}<button className="btn btn-c" disabled={busy} onClick={() => void save()}>Save</button></div>
    </Modal>
  );
}

export default function Timetable() {
  const [tab, setTab] = useState("grid");
  return (
    <Page title="Timetable" sub="Plan the weekly timetable for each section. Teachers, students and parents see it automatically.">
      <Tabs value={tab} onChange={setTab} tabs={[["grid", "Weekly timetable"], ["periods", "School periods"]]} />
      {tab === "grid" ? <Grid /> : <Periods />}
    </Page>
  );
}
