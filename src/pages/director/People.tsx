import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { Icon } from "../../components/ui";
import { Badge, FormModal, Page, Pager, SecretModal, Sel, Table, Tabs, callAdmin, errMsg, secLabel, useConfirm, useDebounced, useList, useToast, must, type FieldDef } from "../../components/kit";

type Kind = "student" | "teacher" | "director" | "parent";
const PS = 10, NONE = "00000000-0000-0000-0000-000000000000";
async function addEmails(rows: any[]) {
  if (!rows.length) return rows;
  const { data } = await supabase.rpc("user_directory", { p_ids: rows.map((r) => r.id) });
  const m = new Map((data ?? []).map((d: any) => [d.id, d]));
  return rows.map((r) => ({ ...r, email: (m.get(r.id) as any)?.email ?? "", last: (m.get(r.id) as any)?.last_sign_in_at ?? null }));
}
const splitNos = (t: string) => t.split(/[\s,;/|]+/).filter(Boolean);
async function resolveKids(text: string): Promise<{ ids: string[]; nos: number[]; error?: string }> {
  const nos = splitNos(text).map(Number);
  if (nos.some((n) => !Number.isInteger(n))) return { ids: [], nos: [], error: "Student numbers must be digits only, for example 1000, 1001." };
  if (!nos.length) return { ids: [], nos: [] };
  const { data } = await supabase.from("students").select("id,student_no").in("student_no", nos);
  const found = new Map((data ?? []).map((x: any) => [x.student_no, x.id as string]));
  const missing = nos.filter((n) => !found.has(n));
  return missing.length ? { ids: [], nos, error: `No student has the number ${missing.join(", ")}.` } : { ids: nos.map((n) => found.get(n)!), nos };
}
const EMAIL = /^\S+@\S+\.\S+$/, PHONE = /^[0-9+() -]{6,20}$/;

export default function People() {
  const toast = useToast(), confirm = useConfirm();
  const [sp] = useSearchParams(); const k0 = sp.get("kind");
  const [kind, setKind] = useState<Kind>(k0 === "teacher" || k0 === "director" ? k0 : "student");
  const [q, setQ] = useState(""); const dq = useDebounced(q, 300);
  const [status, setStatus] = useState("active"); const [section, setSection] = useState("");
  const [page, setPage] = useState(0); const [total, setTotal] = useState(0); const [tick, setTick] = useState(0);
  const [edit, setEdit] = useState<any | "new" | null>(null);
  const [secret, setSecret] = useState<{ name: string; email?: string; pw: string } | null>(null);
  const sections = useList(() => must(supabase.from("sections").select("id,grade,name,stream,academic_years(name)").order("grade").order("name")));

  const { rows, loading, reload } = useList(async () => {
    const from = page * PS, to = from + PS - 1;
    if (kind === "director" || kind === "parent") {
      const ur = await must(supabase.from("user_roles").select("user_id").eq("role", kind));
      let qy = supabase.from("profiles").select("id,full_name,phone,active", { count: "exact" }).in("id", ur.length ? ur.map((x: any) => x.user_id) : [NONE]);
      if (dq) qy = qy.ilike("full_name", `%${dq}%`);
      if (status !== "all") qy = qy.eq("active", status === "active");
      const { data, count, error } = await qy.order("full_name").range(from, to);
      if (error) throw error; setTotal(count ?? 0);
      const base = (data ?? []).map((p: any) => ({ id: p.id, name: p.full_name, phone: p.phone, active: p.active, kids: [] as { no: number; name: string; rel: string }[] }));
      if (kind === "parent" && base.length) {
        const links = await must(supabase.from("parent_students").select("parent_id,relationship,students(student_no,profiles!students_id_fkey(full_name))").in("parent_id", base.map((b) => b.id)));
        links.forEach((l: any) => base.find((b) => b.id === l.parent_id)?.kids.push({ no: l.students?.student_no, name: l.students?.profiles?.full_name, rel: l.relationship }));
      }
      return addEmails(base);
    }
    const tbl = kind === "student" ? "students" : "teachers";
    const cols = kind === "student" ? "student_no" : "staff_no, background";
    const extra = kind === "student" ? `, enrollments${section ? "!inner" : ""}(section_id, sections(grade,name,stream))` : "";
    let qy: any = supabase.from(tbl).select(`id, ${cols}, ${kind === "student" ? "profiles!students_id_fkey!inner" : "profiles!inner"}(full_name,phone,active)${extra}`, { count: "exact" });
    if (dq) qy = qy.ilike("profiles.full_name", `%${dq}%`);
    if (status !== "all") qy = qy.eq("profiles.active", status === "active");
    if (kind === "student" && section) qy = qy.eq("enrollments.section_id", section);
    const { data, count, error } = await qy.order(kind === "student" ? "student_no" : "staff_no").range(from, to);
    if (error) throw error; setTotal(count ?? 0);
    return addEmails((data ?? []).map((r: any) => ({ id: r.id, no: r.student_no ?? r.staff_no, name: r.profiles.full_name, phone: r.profiles.phone, active: r.profiles.active, background: r.background, secs: (r.enrollments ?? []).map((e: any) => secLabel(e.sections)).join(", ") })));
  }, [kind, dq, status, section, page, tick]);
  const refresh = () => { setTick((t) => t + 1); reload(); };
  useEffect(() => { setPage(0); }, [kind, dq, status, section]);

  const toggleActive = async (r: any) => {
    const ok = await confirm({ title: r.active ? "Deactivate this account?" : "Reactivate this account?", danger: r.active, ok: r.active ? "Deactivate" : "Reactivate",
      text: r.active ? `${r.name} will no longer be able to sign in. Their records are kept.` : `${r.name} will be able to sign in again.` });
    if (!ok) return;
    const res = await callAdmin({ action: "set_active", user_id: r.id, active: !r.active });
    if (res.error) toast(res.error, "err"); else { toast(r.active ? "Account deactivated" : "Account reactivated"); refresh(); }
  };
  const resetPw = async (r: any) => {
    if (!(await confirm({ title: "Reset password?", ok: "Reset", text: `A new temporary password will be created for ${r.name}. Their old password stops working.` }))) return;
    const res = await callAdmin({ action: "reset_password", user_id: r.id });
    if (res.error) toast(res.error, "err"); else setSecret({ name: r.name, pw: res.data.temp_password });
  };

  const create = async (v: Record<string, string>) => {
    const email = v.email.trim();
    if (!EMAIL.test(email)) return "Enter a valid email address.";
    if (v.full_name.trim().length < 2) return "Enter the full name.";
    if (v.phone && !PHONE.test(v.phone)) return "Phone can contain digits, spaces, + ( ) and -.";
    let student_ids: string[] = [];
    if (kind === "parent") { const k = await resolveKids(v.children ?? ""); if (k.error) return k.error; student_ids = k.ids; }
    const res = await callAdmin({ action: "create_user", email, full_name: v.full_name, role: kind, phone: v.phone, background: v.background, section_id: v.section_id, student_ids, relationship: v.relationship });
    if (res.error) return res.error;
    setSecret({ name: v.full_name, email, pw: res.data.temp_password }); refresh(); return null;
  };
  const save = async (v: Record<string, string>) => {
    if (v.full_name.trim().length < 2) return "Enter the full name.";
    if (v.phone && !PHONE.test(v.phone)) return "Phone can contain digits, spaces, + ( ) and -.";
    if (v.email && !EMAIL.test(v.email)) return "Enter a valid email address.";
    const p = await supabase.from("profiles").update({ full_name: v.full_name.trim(), phone: v.phone.trim() || null }).eq("id", edit.id);
    if (p.error) return errMsg(p.error);
    if (kind === "teacher") { const t = await supabase.from("teachers").update({ background: v.background.trim() || null }).eq("id", edit.id); if (t.error) return errMsg(t.error); }
    if (kind === "parent") {
      const k = await resolveKids(v.children ?? ""); if (k.error) return k.error;
      const have: any[] = edit.kids ?? []; const wanted = new Set(k.nos);
      const drop = have.filter((h) => !wanted.has(h.no)).map((h) => h.no), add = k.nos.filter((n) => !have.some((h) => h.no === n));
      if (drop.length) { const { data: st } = await supabase.from("students").select("id").in("student_no", drop); const d = await supabase.from("parent_students").delete().eq("parent_id", edit.id).in("student_id", (st ?? []).map((x: any) => x.id)); if (d.error) return errMsg(d.error); }
      if (add.length) { const { data: st } = await supabase.from("students").select("id").in("student_no", add); const i = await supabase.from("parent_students").insert((st ?? []).map((x: any) => ({ parent_id: edit.id, student_id: x.id, relationship: have[0]?.rel ?? "Parent" }))); if (i.error) return errMsg(i.error); }
    }
    if (v.email) { const r = await callAdmin({ action: "update_email", user_id: edit.id, email: v.email.trim() }); if (r.error) return r.error; }
    toast("Saved"); refresh(); return null;
  };

  const label = { student: "student", teacher: "teacher", director: "director", parent: "parent" }[kind];
  const fields: FieldDef[] = edit === "new"
    ? [{ k: "full_name", label: "Full name", required: true, max: 120 }, { k: "email", label: "Email", type: "email", required: true },
       { k: "phone", label: "Phone", max: 20 },
       ...(kind === "teacher" ? [{ k: "background", label: "Background (optional)", type: "textarea" as const, max: 500 }] : []),
       ...(kind === "parent" ? [{ k: "children", label: "Children's student numbers", required: true, hint: "For example 1000, 1001. You can see student numbers on the Students tab." }, { k: "relationship", label: "Relationship", type: "select" as const, options: ["Mother", "Father", "Guardian", "Other"].map((x) => ({ v: x, l: x })) }] : []),
       ...(kind === "student" ? [{ k: "section_id", label: "Section (optional)", type: "select" as const, options: sections.rows.map((s: any) => ({ v: s.id, l: `${secLabel(s)} (${s.academic_years?.name})` })), hint: "You can also enrol students later under School setup." }] : [])]
    : [{ k: "full_name", label: "Full name", required: true, max: 120 }, { k: "phone", label: "Phone", max: 20 },
       ...(kind === "teacher" ? [{ k: "background", label: "Background", type: "textarea" as const, max: 500 }] : []),
       ...(kind === "parent" ? [{ k: "children", label: "Children's student numbers", hint: "Add or remove numbers to change who this parent can see.", full: true }] : []),
       { k: "email", label: "New email (leave empty to keep)", type: "email" as const, full: true }];

  return (
    <Page title="People" sub="Create and manage accounts. Accounts are never deleted, only deactivated." back={sp.get("kind") ? { to: "/app/director", label: "Dashboard" } : undefined}
      actions={<>{kind !== "director" && <Link className="btn btn-w" to={`/app/director/people/import?kind=${kind}`}><Icon n="upload" />Import from CSV</Link>}<button className="btn btn-c" onClick={() => setEdit("new")}>Add {label}</button></>}>
      <Tabs value={kind} onChange={(k) => { setKind(k as Kind); setSection(""); }} tabs={[["student", "Students"], ["teacher", "Teachers"], ["parent", "Parents"], ["director", "Directors"]]} />
      <div className="kt-bar">
        <input className="ap-inp" type="search" placeholder="Search by name…" aria-label="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
        <Sel label="Status" value={status} onChange={setStatus} options={[{ v: "active", l: "Active" }, { v: "inactive", l: "Inactive" }, { v: "all", l: "All" }]} />
        {kind === "student" && <Sel label="Section" value={section} onChange={setSection} all="All sections" options={sections.rows.map((s: any) => ({ v: s.id, l: `${secLabel(s)} (${s.academic_years?.name})` }))} />}
      </div>
      <Table loading={loading} rows={rows} empty={`No ${label}s found.`} cols={[
        ...(kind === "student" || kind === "teacher" ? [{ h: kind === "student" ? "Student no." : "Staff no.", r: (r: any) => r.no }] : []),
        { h: "Name", r: (r: any) => <b>{r.name}</b> }, { h: "Email", r: (r: any) => r.email || "–" }, { h: "Phone", r: (r: any) => r.phone || "–" },
        ...(kind === "student" ? [{ h: "Section", r: (r: any) => r.secs || "Not enrolled" }] : []),
        ...(kind === "parent" ? [{ h: "Children", r: (r: any) => (r.kids?.length ? r.kids.map((k: any) => `${k.name} (${k.no})`).join(", ") : "None linked") }] : []),
        { h: "Status", r: (r: any) => <Badge kind={r.active ? "ok" : "off"}>{r.active ? "Active" : "Inactive"}</Badge> }, { h: "Last sign-in", r: (r: any) => (r.last ? new Date(r.last).toLocaleDateString() : "Never") },
        { h: "Actions", r: (r: any) => <div className="kt-acts">
          <button className="btn btn-w kt-mini" onClick={() => setEdit(r)}>Edit</button>
          <button className="btn btn-w kt-mini" onClick={() => resetPw(r)}>Reset password</button>
          <button className="btn btn-w kt-mini" onClick={() => toggleActive(r)}>{r.active ? "Deactivate" : "Reactivate"}</button></div> }]} />
      <Pager page={page} size={PS} total={total} onPage={setPage} />
      {edit && <FormModal key={edit === "new" ? "new" : edit.id} title={edit === "new" ? `Add ${label}` : `Edit ${edit.name}`} fields={fields}
        initial={edit === "new" ? { relationship: "Mother" } : { full_name: edit.name, phone: edit.phone ?? "", background: edit.background ?? "", children: (edit.kids ?? []).map((k: any) => k.no).join(", ") }}
        saveLabel={edit === "new" ? "Create account" : "Save"} onSave={edit === "new" ? create : save} onClose={() => setEdit(null)} />}
      {secret && <SecretModal {...secret} onClose={() => setSecret(null)} />}
    </Page>
  );
}
