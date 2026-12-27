import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { download, stamp, toCsv } from "../../lib/csv";
import { makeZip } from "../../lib/zip";
import { Icon } from "../../components/ui";
import { Badge, Page, useList, useToast } from "../../components/kit";

const TABLES: [string, string][] = [["academic_years", "id"], ["terms", "id"], ["sections", "id"], ["subjects", "id"], ["profiles", "id"], ["user_roles", "user_id"], ["students", "id"], ["teachers", "id"],
  ["enrollments", "id"], ["teaching_assignments", "id"], ["assessments", "id"], ["scores", "id"], ["result_publications", "assignment_id"], ["announcements", "id"], ["support_tickets", "id"], ["audit_log", "id"]];

async function fetchAll(table: string, order: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select("*").order(order).range(from, from + 999);
    if (error) throw error; out.push(...(data ?? [])); if ((data ?? []).length < 1000) break;
  }
  return out;
}
const csvOf = (rows: any[]) => { if (!rows.length) return toCsv([["(no rows)"]]); const cols = Object.keys(rows[0]); return toCsv([cols, ...rows.map((r) => cols.map((c) => (typeof r[c] === "object" && r[c] !== null ? JSON.stringify(r[c]) : r[c])))]); };

export default function Backup() {
  const toast = useToast(); const [busy, setBusy] = useState(""); const [done, setDone] = useState<string | null>(null);
  const last = useList(async () => { const { data, error } = await supabase.rpc("last_backup"); if (error) throw error; return [data]; });
  const lastAt: string | null = last.rows[0] ?? null;
  const days = lastAt ? Math.floor((Date.now() - new Date(lastAt).getTime()) / 86400000) : null;

  const run = async () => {
    try {
      const data: Record<string, any[]> = {};
      for (const [t, o] of TABLES) { setBusy(`Reading ${t.replace(/_/g, " ")}…`); data[t] = await fetchAll(t, o); }
      setBusy("Reading emails…");
      const ids = data.profiles.map((p) => p.id), dir: any[] = [];
      for (let i = 0; i < ids.length; i += 500) { const r = await supabase.rpc("user_directory", { p_ids: ids.slice(i, i + 500) }); if (r.error) throw r.error; dir.push(...(r.data ?? [])); }
      const role = new Map(data.user_roles.map((r) => [r.user_id, r.role])), dmap = new Map(dir.map((d) => [d.id, d]));
      const accounts = data.profiles.map((p) => ({ id: p.id, full_name: p.full_name, email: dmap.get(p.id)?.email ?? "", role: role.get(p.id) ?? "", phone: p.phone ?? "", active: p.active, last_sign_in_at: dmap.get(p.id)?.last_sign_in_at ?? "" }));
      // human-friendly scores sheet
      const sub = new Map(data.subjects.map((s) => [s.id, s])), sec = new Map(data.sections.map((s) => [s.id, s])), term = new Map(data.terms.map((s) => [s.id, s]));
      const ta = new Map(data.teaching_assignments.map((a) => [a.id, a])), am = new Map(data.assessments.map((a) => [a.id, a])), prof = new Map(data.profiles.map((p) => [p.id, p])), stu = new Map(data.students.map((s) => [s.id, s]));
      const readable = data.scores.map((s) => { const a = am.get(s.assessment_id), x = a && ta.get(a.assignment_id), se = x && sec.get(x.section_id);
        return { student_no: stu.get(s.student_id)?.student_no ?? "", student: prof.get(s.student_id)?.full_name ?? "", section: se ? `Grade ${se.grade} ${se.name}` : "", subject: x ? sub.get(x.subject_id)?.name ?? "" : "", term: x ? term.get(x.term_id)?.name ?? "" : "", assessment: a?.name ?? "", out_of: a?.max_score ?? "", score: s.score }; });
      setBusy("Packing the files…");
      const readme = `EduRecord backup · ${new Date().toLocaleString()}\r\n\r\nThis ZIP contains one CSV file per table. Open them with Excel or Google Sheets.\r\n\r\n- accounts.csv: everyone's name, email, role and last sign-in.\r\n- scores_readable.csv: every score with student, class, subject, term and assessment in plain words.\r\n- the other files are the raw tables, kept exactly as stored (ids link the tables together).\r\n\r\nPasswords are never included and cannot be exported.\r\nThis file contains personal data about students and staff. Keep it somewhere safe and private.\r\nRestoring a backup into a fresh database is a developer task. Keep the file, and ask for help if you ever need it.\r\n`;
      const files = [{ name: "README.txt", data: readme }, { name: "accounts.csv", data: csvOf(accounts) }, { name: "scores_readable.csv", data: csvOf(readable) }, ...TABLES.map(([t]) => ({ name: `${t}.csv`, data: csvOf(data[t]) }))];
      download(`edurecord-backup-${stamp()}.zip`, makeZip(files), "application/zip");
      await supabase.rpc("record_export", { p_what: "Full backup downloaded" });
      setDone(`${data.scores.length} scores, ${data.profiles.length} accounts and ${TABLES.length - 3} other tables saved.`); last.reload(); toast("Backup downloaded");
    } catch { toast("The backup could not be completed. Please try again.", "err"); } finally { setBusy(""); }
  };
  return (
    <Page title="Backup" sub="Download a complete copy of your school's data. Do this regularly.">
      <div className="t ap-panel kt-card" style={{ maxWidth: 720 }}>
        <div className="kt-row"><h3>Full backup (ZIP)</h3>{days === null ? <Badge kind="lock">Never backed up</Badge> : <Badge kind={days > 30 ? "lock" : days > 14 ? "warn" : "ok"}>Last backup {days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`}</Badge>}</div>
        <p className="ap-empty" style={{ margin: "10px 0 16px" }}>Includes accounts, classes, enrolments, assessments, every score, announcements, support messages and the audit log, as Excel-friendly CSV files plus a readable scores sheet.</p>
        <button className="btn btn-c" disabled={!!busy} onClick={() => void run()}><Icon n="download" />{busy || "Download backup now"}</button>
        {done && <div className="ap-ok" role="status" style={{ marginTop: 16 }}>{done}</div>}</div>
      <div className="t ap-panel" style={{ maxWidth: 720 }}><h3 style={{ fontSize: 20 }}>Good to know</h3>
        <ul className="ap-empty" style={{ margin: "10px 0 0", paddingLeft: 20, lineHeight: 1.8 }}>
          <li>Back up at least once a month, and before the end of every term.</li>
          <li>The file contains personal data. Store it privately (an encrypted drive or a protected folder).</li>
          <li>Passwords are never exported.</li>
          <li>The free Supabase plan does not include automatic backups, and it may pause a project that has had no activity for a week. Check Supabase's current terms. Using the site weekly and keeping these backups protects you.</li></ul></div>
    </Page>
  );
}
