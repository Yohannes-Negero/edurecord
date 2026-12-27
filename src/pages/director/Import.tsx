import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { download, parseCsv, stamp, toCsv } from "../../lib/csv";
import { Icon } from "../../components/ui";
import { Badge, Page, Table, Tabs, callAdmin, must, secLabel, useList, useToast } from "../../components/kit";

type Kind = "student" | "teacher" | "parent";
type Row = { n: number; name: string; email: string; phone: string; extra: string; sectionId?: string; sectionText?: string; kids?: string[]; kidNos?: string; error?: string };
type Result = { email: string; ok: boolean; error?: string; temp_password?: string };
const EMAIL = /^\S+@\S+\.\S+$/, PHONE = /^[0-9+() -]{6,20}$/, MAX = 500, CHUNK = 25;
const norm = (x: string) => x.toLowerCase().replace(/grade|natural|social|science|[\s_.\-]/g, "");
const HEAD: Record<string, string[]> = { name: ["full_name", "fullname", "name", "full name"], email: ["email", "e-mail", "email address"], phone: ["phone", "telephone", "mobile"], section: ["section", "class"], background: ["background", "bio"], kids: ["student_numbers", "student numbers", "children", "child", "student_no", "student no", "students"] };
const col = (head: string[], k: string) => head.findIndex((h) => HEAD[k].includes(h.trim().toLowerCase()));

export default function ImportPeople() {
  const [sp] = useSearchParams(); const toast = useToast();
  const [kind, setKind] = useState<Kind>(sp.get("kind") === "teacher" ? "teacher" : sp.get("kind") === "parent" ? "parent" : "student");
  const [rows, setRows] = useState<Row[] | null>(null); const [fileName, setFileName] = useState("");
  const [run, setRun] = useState<{ done: number; total: number } | null>(null); const [results, setResults] = useState<Map<string, Result> | null>(null);
  const secs = useList(() => must(supabase.from("sections").select("id,grade,name,stream,academic_years(name,is_active)").order("grade").order("name")));
  const active = secs.rows.filter((s: any) => s.academic_years?.is_active);

  const template = () => download(`edurecord-${kind}s-template.csv`, toCsv(kind === "student"
    ? [["full_name", "email", "phone", "section"], ["Abel Tesfaye", "abel.tesfaye@school.edu", "+251911000001", "11A"], ["Meron Kebede", "meron.kebede@school.edu", "", "11A"]]
    : kind === "parent" ? [["full_name", "email", "phone", "student_numbers"], ["Almaz Tesfaye", "almaz.tesfaye@mail.com", "+251911000003", "1000 1001"], ["Kebede Alemu", "kebede.alemu@mail.com", "", "1002"]]
    : [["full_name", "email", "phone", "background"], ["Tigist Haile", "tigist.haile@school.edu", "+251911000002", "BSc Mathematics"]]));

  const load = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 1024 * 1024) return toast("That file is too large. Use a CSV file under 1 MB.", "err");
    let known = new Map<number, string>();
    if (kind === "parent") { for (let from = 0; ; from += 1000) { const { data: st } = await supabase.from("students").select("id,student_no").order("student_no").range(from, from + 999); (st ?? []).forEach((x: any) => known.set(x.student_no, x.id)); if ((st ?? []).length < 1000) break; } }
    const data = parseCsv(await f.text());
    if (data.length < 2) return toast("The file has no rows. Use the template: the first row must be the column names.", "err");
    const head = data[0]; const ci = { name: col(head, "name"), email: col(head, "email"), phone: col(head, "phone"), section: col(head, "section"), bg: col(head, "background"), kids: col(head, "kids") };
    if (ci.name < 0 || ci.email < 0) return toast("The first row must include the columns full_name and email. Download the template to see the format.", "err");
    if (data.length - 1 > MAX) return toast(`Please import at most ${MAX} people at a time.`, "err");
    const seen = new Set<string>();
    const out: Row[] = data.slice(1).map((r, i) => {
      const g = (k: number) => (k >= 0 ? (r[k] ?? "").trim() : "");
      const row: Row = { n: i + 2, name: g(ci.name), email: g(ci.email).toLowerCase(), phone: g(ci.phone), extra: g(ci.bg), sectionText: g(ci.section) };
      if (kind === "parent") {
        row.kidNos = g(ci.kids); const nos = row.kidNos.split(/[\s,;/|]+/).filter(Boolean).map(Number);
        if (!nos.length || nos.some((n) => !Number.isInteger(n))) row.error = "Student numbers are missing or not valid";
        else if (nos.some((n) => !known.has(n))) row.error = `Student number ${nos.filter((n) => !known.has(n)).join(", ")} was not found`;
        else row.kids = nos.map((n) => known.get(n)!);
      }
      if (row.error) { /* keep the first problem */ }
      else if (row.name.length < 2) row.error = "Name is missing";
      else if (!EMAIL.test(row.email)) row.error = "Email is not valid";
      else if (seen.has(row.email)) row.error = "Email appears twice in this file";
      else if (row.phone && !PHONE.test(row.phone)) row.error = "Phone number is not valid";
      else if (kind === "student" && row.sectionText) {
        const hit = active.filter((s: any) => [norm(`${s.grade}${s.name}`), norm(`${s.grade}${s.stream ?? ""}${s.name}`)].includes(norm(row.sectionText!)));
        if (hit.length === 1) row.sectionId = hit[0].id; else row.error = hit.length ? "Section matches more than one class" : `Section “${row.sectionText}” was not found in the active year`;
      }
      if (!row.error) seen.add(row.email);
      return row;
    });
    setFileName(f.name); setRows(out);
  };

  const ready = rows?.filter((r) => !r.error) ?? [], bad = rows?.filter((r) => r.error) ?? [];
  const start = async () => {
    setRun({ done: 0, total: ready.length }); const map = new Map<string, Result>();
    for (let i = 0; i < ready.length; i += CHUNK) {
      const chunk = ready.slice(i, i + CHUNK);
      const res = await callAdmin({ action: "bulk_create", role: kind, users: chunk.map((r) => ({ email: r.email, full_name: r.name, phone: r.phone, background: r.extra, section_id: r.sectionId ?? "", student_ids: r.kids ?? [] })) });
      if (res.error) chunk.forEach((r) => map.set(r.email, { email: r.email, ok: false, error: res.error }));
      else (res.data.results as Result[]).forEach((x) => map.set(x.email.toLowerCase(), x));
      setRun({ done: Math.min(i + CHUNK, ready.length), total: ready.length });
    }
    setResults(map); setRun(null);
  };
  const created = results ? [...results.values()].filter((r) => r.ok) : [];
  const credCsv = () => download(`edurecord-new-${kind}s-${stamp()}.csv`, toCsv([["full_name", "email", "temporary_password", kind === "parent" ? "children" : "section"],
    ...ready.filter((r) => results?.get(r.email)?.ok).map((r) => [r.name, r.email, results!.get(r.email)!.temp_password, kind === "parent" ? r.kidNos ?? "" : r.sectionText ?? ""])]));
  const step = results ? 3 : rows ? 2 : 1;
  const reset = () => { setRows(null); setResults(null); setFileName(""); };

  return (
    <Page title="Import from CSV" sub="Create many accounts at once from a spreadsheet." back={{ to: "/app/director/people", label: "People" }}>
      <div className="im-steps" aria-label="Steps"><span className={step === 1 ? "on" : ""}><b>1</b>Choose file</span><span className={step === 2 ? "on" : ""}><b>2</b>Check</span><span className={step === 3 ? "on" : ""}><b>3</b>Accounts created</span></div>

      {step === 1 && <>
        <Tabs value={kind} onChange={(k) => setKind(k as Kind)} tabs={[["student", "Students"], ["teacher", "Teachers"], ["parent", "Parents"]]} />
        <div className="t ap-panel kt-card"><h3 style={{ fontSize: 20 }}>How it works</h3>
          <ol className="ap-empty" style={{ margin: "8px 0 14px", paddingLeft: 20, lineHeight: 1.8 }}>
            <li>Download the template and open it in Excel or Google Sheets.</li>
            <li>Fill in one {kind} per row{kind === "student" ? ". In the section column write the class, for example 11A (leave empty to enrol later)." : kind === "parent" ? ". In student_numbers write the numbers of their children, separated by spaces (students must already exist)." : "."} Save as CSV.</li>
            <li>Upload it here. You can review every row before anything is created.</li></ol>
          <button className="btn btn-w" onClick={template}><Icon n="download" />Download the {kind} template</button></div>
        <label className="im-drop"><Icon n="upload" /> Choose a CSV file<input type="file" accept=".csv,.txt,text/csv" hidden onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {kind === "student" && active.length > 0 && <p className="ap-empty" style={{ marginTop: 12 }}>Sections you can use this year: {active.map((s: any) => secLabel(s)).join(" · ")}</p>}
      </>}

      {step === 2 && rows && <>
        <div className="im-sum"><Badge kind="off">{fileName}</Badge><Badge kind="ok">{ready.length} ready</Badge>{bad.length > 0 && <Badge kind="lock">{bad.length} with problems (will be skipped)</Badge>}</div>
        <Table rows={rows} loading={false} empty="No rows." cols={[
          { h: "Row", r: (r) => r.n }, { h: "Name", r: (r) => <b>{r.name || "–"}</b> }, { h: "Email", r: (r) => r.email || "–" }, { h: "Phone", r: (r) => r.phone || "–" },
          ...(kind === "student" ? [{ h: "Section", r: (r: Row) => r.sectionText || "Not enrolled" }] : []),
          ...(kind === "parent" ? [{ h: "Children (student no.)", r: (r: Row) => r.kidNos || "–" }] : []),
          { h: "Check", r: (r) => (r.error ? <Badge kind="lock">{r.error}</Badge> : <Badge kind="ok">Ready</Badge>) }]} />
        {run ? <div style={{ marginTop: 18 }}><div className="im-prog"><i style={{ width: (run.done / run.total) * 100 + "%" }} /></div><p>Creating accounts… {run.done} of {run.total}. Please keep this page open.</p></div> :
          <div className="kt-actions"><button className="btn btn-w" onClick={reset}>← Choose another file</button>
            <button className="btn btn-c" disabled={ready.length === 0} onClick={start}>Create {ready.length} account{ready.length === 1 ? "" : "s"}</button></div>}
      </>}

      {step === 3 && results && <>
        <div className="banner">Save the temporary passwords now. They are shown <b>only once</b>. Give each person theirs privately; they must choose their own password at first sign-in.</div>
        <div className="im-sum"><Badge kind="ok">{created.length} created</Badge>{results.size - created.length > 0 && <Badge kind="lock">{results.size - created.length} failed</Badge>}</div>
        <Table rows={ready} loading={false} empty="Nothing was created." cols={[
          { h: "Name", r: (r) => <b>{r.name}</b> }, { h: "Email", r: (r) => r.email },
          { h: "Result", r: (r) => { const x = results.get(r.email); return x?.ok ? <Badge kind="ok">Created</Badge> : <Badge kind="lock">{x?.error ?? "Not created"}</Badge>; } },
          { h: "Temporary password", r: (r) => <span className="mono">{results.get(r.email)?.temp_password ?? "–"}</span> }]} />
        <div className="kt-actions noprint"><button className="btn btn-w" onClick={() => window.print()}>Print</button>
          <button className="btn btn-w" onClick={credCsv}><Icon n="download" />Download passwords (CSV)</button>
          <Link className="btn btn-c" to="/app/director/people">Done</Link></div>
      </>}
    </Page>
  );
}
