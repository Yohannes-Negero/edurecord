import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { download, stamp, toCsv } from "../../lib/csv";
import { Icon, Logo } from "../../components/ui";
import { Who, Badge, Page, Sel, Table, must, rateKind, secLabel, useList, useToast } from "../../components/kit";

type Student = { student_no: number; name: string; average: number | null; rating: string | null; rank: number | null; subjects: { subject: string; scaled: number | null; published: boolean; rating: string | null; assessments: { name: string; max: number; score: number | null }[] }[] };
type Report = { size: number; rows: Student[] };
const getReport = async (term: string, section: string, pubOnly: boolean): Promise<Report> => {
  const { data, error } = await supabase.rpc("class_report", { p_term: term, p_section: section, p_published_only: pubOnly }); if (error) throw error; return data as Report;
};
const csvRows = (label: string, rep: Report) => {
  const subs = [...new Set(rep.rows.flatMap((r) => r.subjects.map((s) => s.subject)))].sort();
  return { subs, rows: rep.rows.map((r) => [label, r.student_no, r.name, ...subs.map((s) => r.subjects.find((x) => x.subject === s)?.scaled ?? ""), r.average ?? "", r.rating ?? "", r.rank ?? ""]) };
};

export default function Reports() {
  const toast = useToast();
  const terms = useList(() => must(supabase.from("terms").select("id,name,academic_year_id,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState(""); const [section, setSection] = useState(""); const [pubOnly, setPubOnly] = useState(true); const [cards, setCards] = useState(false);
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || "";
  const t = terms.rows.find((x: any) => x.id === termId);
  const secs = useList(async () => t ? must(supabase.from("sections").select("id,grade,name,stream").eq("academic_year_id", t.academic_year_id).order("grade").order("name")) : [], [t?.academic_year_id]);
  const secId = secs.rows.find((s: any) => s.id === section)?.id ?? secs.rows[0]?.id ?? "";
  const sec = secs.rows.find((s: any) => s.id === secId);
  const rep = useList(async () => (termId && secId ? [await getReport(termId, secId, pubOnly)] : []), [termId, secId, pubOnly]);
  const report: Report | undefined = rep.rows[0];
  const logIt = (what: string) => void supabase.rpc("record_export", { p_what: what });

  const csvOne = () => { if (!report || !sec) return; const { subs, rows } = csvRows(secLabel(sec), report);
    download(`results-${secLabel(sec).replace(/\W+/g, "-")}-${stamp()}.csv`, toCsv([["Section", "Student no.", "Name", ...subs, "Average", "Rating", "Rank"], ...rows])); logIt(`Class results exported: ${secLabel(sec)} · ${t?.name}`); };
  const csvAll = async () => {
    try {
      const all = await Promise.all(secs.rows.map(async (s: any) => ({ s, rep: await getReport(termId, s.id, pubOnly) })));
      const subs = [...new Set(all.flatMap((a) => a.rep.rows.flatMap((r) => r.subjects.map((x) => x.subject))))].sort();
      const rows = all.flatMap((a) => a.rep.rows.map((r) => [secLabel(a.s), r.student_no, r.name, ...subs.map((n) => r.subjects.find((x) => x.subject === n)?.scaled ?? ""), r.average ?? "", r.rating ?? "", r.rank ?? ""]));
      download(`results-all-sections-${stamp()}.csv`, toCsv([["Section", "Student no.", "Name", ...subs, "Average", "Rating", "Rank"], ...rows])); logIt(`Class results exported: all sections · ${t?.name}`);
    } catch { toast("Could not build the export. Please try again.", "err"); }
  };
  const printCards = () => { logIt(`Report cards printed: ${sec ? secLabel(sec) : ""} · ${t?.name}`); window.print(); };

  return (
    <Page title="Reports & export" sub="Download class results or print report cards for a whole section.">
      <div className="kt-bar noprint">
        <Sel label="Term" value={termId} onChange={(v) => { setTerm(v); setSection(""); setCards(false); }} options={terms.rows.map((x: any) => ({ v: x.id, l: `${x.name} (${x.academic_years?.name})${x.is_active ? " · active" : ""}` }))} />
        <Sel label="Section" value={secId} onChange={(v) => { setSection(v); setCards(false); }} options={secs.rows.map((s: any) => ({ v: s.id, l: secLabel(s) }))} />
        <label className="kt-check"><input type="checkbox" checked={pubOnly} onChange={(e) => setPubOnly(e.target.checked)} /> Only published results</label></div>
      <div className="kt-acts noprint" style={{ marginBottom: 18 }}>
        <button className="btn btn-c" disabled={!report?.rows.length} onClick={csvOne}><Icon n="download" />Results of this section (CSV)</button>
        <button className="btn btn-w" disabled={!secs.rows.length} onClick={() => void csvAll()}><Icon n="download" />All sections (CSV)</button>
        <button className="btn btn-w" disabled={!report?.rows.length} onClick={() => setCards(true)}><Icon n="print" />Report cards…</button></div>

      <div className="noprint"><Table loading={rep.loading} rows={report?.rows ?? []} empty={secs.rows.length ? "No students or no results for this section yet." : "There are no sections in this year yet."} cols={[
        { h: "Rank", r: (r: Student) => r.rank ?? "–" }, { h: "Student no.", r: (r: Student) => r.student_no }, { h: "Name", r: (r: Student) => <Who name={r.name} /> },
        { h: "Subjects", r: (r: Student) => r.subjects.length }, { h: "Average", r: (r: Student) => r.average ?? "–" },
        { h: "Rating", r: (r: Student) => (r.rating ? <Badge kind={rateKind(Number(r.average))}>{r.rating}</Badge> : "–") }]} /></div>

      {cards && report && sec && <>
        <div className="kt-row noprint" style={{ margin: "26px 0 14px" }}><h2 style={{ fontSize: 24 }}>Report cards · {secLabel(sec)}</h2>
          <div className="kt-acts"><button className="btn btn-w kt-mini" onClick={() => setCards(false)}>← Close preview</button><button className="btn btn-c" onClick={printCards}><Icon n="print" />Print or save as PDF</button></div></div>
        <p className="ap-empty noprint" style={{ marginBottom: 14 }}>In the print window, choose “Save as PDF” as the printer to get one file. Each student gets their own page.</p>
        {report.rows.map((r) => (
          <div key={r.student_no} className="rcpage">
            <div className="rc-top"><div><Logo /><h2 style={{ marginTop: 10 }}>Report card</h2></div><div style={{ textAlign: "right" }}><b>{r.name}</b> · No. {r.student_no}<br />{secLabel(sec)}<br />{t?.name} · {t?.academic_years?.name}</div></div>
            <div className="kt-tw" style={{ boxShadow: "none" }}><table className="kt-t"><thead><tr><th>Subject</th><th>Assessments</th><th>Total (of 100)</th><th>Rating</th></tr></thead><tbody>
              {r.subjects.map((s) => <tr key={s.subject}><td><b>{s.subject}</b></td><td><div className="rc-chips">{s.assessments.map((a) => <span key={a.name}>{a.name}: {a.score === null ? "–" : Number(a.score)}/{Number(a.max)}</span>)}</div></td>
                <td><b>{s.scaled === null ? "–" : Number(s.scaled).toFixed(1)}</b></td><td>{s.rating ?? "–"}</td></tr>)}
              {r.subjects.length === 0 && <tr><td colSpan={4} className="kt-empty">No results yet.</td></tr>}</tbody></table></div>
            <div className="rc-sum"><div><b>{r.average ?? "–"}</b>Average</div><div><b>{r.rating ?? "–"}</b>Overall rating</div><div><b>{r.rank ? `${r.rank} of ${report.size}` : "–"}</b>Section rank</div></div>
            <p className="ap-empty" style={{ marginTop: 12, fontSize: 12 }}>Printed {new Date().toLocaleDateString()}. A dash means not graded.{!pubOnly ? " Includes results that are not yet published." : ""}</p>
          </div>))}
      </>}
    </Page>
  );
}
