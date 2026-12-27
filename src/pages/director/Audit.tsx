import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { Badge, Modal, Page, Pager, Sel, Table, useList } from "../../components/kit";

const PS = 15;
export const ENT: Record<string, string> = { profiles: "account", user_roles: "role", accounts: "account", academic_years: "academic year", terms: "term", sections: "section", subjects: "subject", enrollments: "enrolment", teaching_assignments: "teaching assignment", assessments: "assessment", result_publications: "results", announcements: "announcement", support_tickets: "support ticket", scores: "score", export: "export", parent_students: "parent link", periods: "period", timetable_slots: "timetable slot" };
const FIELD: Record<string, string> = { full_name: "Name", phone: "Phone", active: "Active", must_change_password: "Must change password", is_active: "Active", name: "Name", code: "Code", grade: "Grade", stream: "Stream", starts_on: "Starts on", ends_on: "Ends on", max_score: "Maximum score", score: "Score", title: "Title", body: "Message", audience: "Audience", subject: "Subject", message: "Message", status: "Status", reply: "Reply", published_at: "Published at", locked: "Locked", background: "Background", email: "Email", role: "Role", grade_: "Grade", password: "Password", student_no: "Student number", staff_no: "Staff number" };
const label = (k: string) => FIELD[k] ?? k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const isRef = (k: string) => k === "id" || k.endsWith("_id");
const fmt = (v: any): string => {
  if (v === null || v === undefined || v === "") return "–";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v)) return new Date(v).toLocaleString();
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};
export const VERB: Record<string, string> = { INSERT: "Created", UPDATE: "Updated", DELETE: "Removed", EXPORT: "Exported" };

function sentence(r: any): string {
  const d = r.details ?? {}, to = (k: string) => d[k]?.to;
  if (r.entity === "result_publications") {
    if (d.published_at) return `${to("published_at") ? "Published" : "Unpublished"} results`;
    if (d.locked) return `${to("locked") ? "Locked" : "Unlocked"} results`;
    return `${VERB[r.action]} results settings`;
  }
  if (r.entity === "profiles" && d.active && r.action === "UPDATE") return `${to("active") ? "Reactivated" : "Deactivated"} account`;
  if (r.entity === "support_tickets" && d.reply) return "Replied to support ticket";
  if (r.entity === "terms" && d.is_active) return `${to("is_active") ? "Activated" : "Deactivated"} term`;
  if (r.entity === "academic_years" && d.is_active) return `${to("is_active") ? "Activated" : "Deactivated"} academic year`;
  if (r.entity === "scores") return r.action === "UPDATE" ? "Changed a published score" : r.action === "INSERT" ? "Added a score after publishing" : "Removed a score after publishing";
  if (r.entity === "export") return "Exported data";
  return `${VERB[r.action] ?? r.action} ${ENT[r.entity] ?? r.entity}`;
}

export default function Audit() {
  const [entity, setEntity] = useState(""); const [text, setText] = useState(""); const [page, setPage] = useState(0); const [total, setTotal] = useState(0);
  const [open, setOpen] = useState<any | null>(null);
  const { rows, loading } = useList(async () => {
    let q = supabase.from("audit_log").select("*", { count: "exact" }).order("created_at", { ascending: false }).range(page * PS, page * PS + PS - 1);
    if (entity) q = q.eq("entity", entity);
    if (text.trim()) q = q.ilike("summary", `%${text.trim()}%`);
    const { data, count, error } = await q; if (error) throw error; setTotal(count ?? 0);
    const ids = [...new Set((data ?? []).map((d: any) => d.actor).filter(Boolean))];
    const names: Record<string, string> = {};
    if (ids.length) (await supabase.from("profiles").select("id,full_name").in("id", ids)).data?.forEach((p: any) => { names[p.id] = p.full_name; });
    return (data ?? []).map((d: any) => ({ ...d, who: d.actor ? names[d.actor] ?? "Unknown user" : "System" }));
  }, [entity, text, page]);
  const upd = open?.action === "UPDATE";
  const entries = open?.details ? Object.entries(open.details as Record<string, any>) : [];
  return (
    <Page title="Audit log" sub="A permanent record of who changed what, and when. It is written by the database and cannot be edited.">
      <div className="kt-bar">
        <input className="ap-inp" type="search" placeholder="Search by name or title…" aria-label="Search the audit log" value={text} onChange={(e) => { setText(e.target.value); setPage(0); }} />
        <Sel label="Type" value={entity} onChange={(v) => { setEntity(v); setPage(0); }} all="All activity" options={Object.keys(ENT).map((e) => ({ v: e, l: ENT[e].replace(/^./, (c) => c.toUpperCase()) }))} /></div>
      <Table loading={loading} rows={rows} empty="Nothing recorded yet." cols={[
        { h: "When", r: (r) => new Date(r.created_at).toLocaleString() }, { h: "Who", r: (r) => <b>{r.who}</b> },
        { h: "Activity", r: (r) => <><b>{sentence(r)}</b>{r.summary && <div className="ap-empty">{r.summary}</div>}</> },
        { h: "", r: (r) => <button className="btn btn-w kt-mini" onClick={() => setOpen(r)}>Details</button> }]} />
      <Pager page={page} size={PS} total={total} onPage={setPage} />
      {open && <Modal title={sentence(open)} onClose={() => setOpen(null)}>
        {open.summary && <p style={{ fontSize: 18, marginBottom: 14 }}><b>{open.summary}</b></p>}
        <dl className="au-meta"><dt>When</dt><dd>{new Date(open.created_at).toLocaleString()}</dd><dt>Done by</dt><dd>{open.who}</dd>
          <dt>Action</dt><dd><Badge kind={open.action === "DELETE" ? "lock" : open.action === "INSERT" ? "ok" : "warn"}>{VERB[open.action]}</Badge></dd><dt>Type</dt><dd style={{ textTransform: "capitalize" }}>{ENT[open.entity] ?? open.entity}</dd></dl>
        <h3 style={{ fontSize: 18, margin: "18px 0 10px" }}>{upd ? "What changed" : open.action === "DELETE" ? "What was removed" : "What was recorded"}</h3>
        {entries.length === 0 ? <p className="ap-empty">{open.entity === "export" ? "Nothing was changed. This records that data was exported." : "No further details were recorded for this older entry."}</p> :
          <div className="kt-tw" style={{ boxShadow: "none" }}><table className="kt-t" style={{ minWidth: 0 }}><thead><tr><th>Field</th>{upd ? <><th>Before</th><th>After</th></> : <th>Value</th>}</tr></thead>
            <tbody>{entries.filter(([k]) => upd || !isRef(k)).map(([k, v]) => (
              <tr key={k}><td><b>{label(k)}</b></td>{upd
                ? (isRef(k) ? <td colSpan={2} className="ap-empty">Changed</td> : <><td className="kt-msg">{fmt(v?.from)}</td><td className="kt-msg"><b>{fmt(v?.to)}</b></td></>)
                : <td className="kt-msg">{fmt(v)}</td>}</tr>))}</tbody></table></div>}
        <div className="kt-actions"><button className="btn btn-c" onClick={() => setOpen(null)}>Close</button></div>
      </Modal>}
    </Page>
  );
}
