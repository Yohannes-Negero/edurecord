import { useState } from "react";
import { supabase } from "../lib/supabase";
import { Logo } from "./ui";
import { Badge, Page, Sel, must, rateKind, useList } from "./kit";

/** The printable report card. Students see their own; parents pass the child's id. */
export default function ReportCardView({ studentId, name, section }: { studentId?: string; name: string; section: string }) {
  const terms = useList(() => must(supabase.from("terms").select("id,name,is_active,academic_years(name)").order("starts_on", { ascending: false })));
  const [term, setTerm] = useState("");
  const termId = term || terms.rows.find((t: any) => t.is_active)?.id || terms.rows[0]?.id || "";
  const rep = useList(async () => {
    if (!termId) return [];
    const { data, error } = studentId ? await supabase.rpc("child_report_card", { p_student: studentId, p_term: termId }) : await supabase.rpc("report_card", { p_term: termId });
    if (error) throw error; return [data];
  }, [termId, studentId]);
  const r: any = rep.rows[0]; const t = terms.rows.find((x: any) => x.id === termId);
  return (
    <Page title={studentId ? `Results · ${name}` : "My results"} sub="Results appear here once the teachers and the director have published them."
      actions={<button className="btn btn-c noprint" disabled={!r?.subjects?.length} onClick={() => window.print()}>Print report card</button>}>
      <div className="kt-bar noprint"><Sel label="Term" value={termId} onChange={setTerm} options={terms.rows.map((x: any) => ({ v: x.id, l: `${x.name} (${x.academic_years?.name})` }))} /></div>
      {rep.loading ? <p>Loading…</p> : !r?.subjects?.length ? <div className="t ap-panel"><p className="ap-empty">No results have been published for this term yet.</p></div> : (
        <div className="t ap-panel rc">
          <div className="rc-top"><div><Logo /><h2 style={{ marginTop: 12 }}>Report card</h2></div>
            <div style={{ textAlign: "right" }}><b>{name}</b><br />{section}<br />{t?.name} · {t?.academic_years?.name}</div></div>
          <div className="kt-tw" style={{ boxShadow: "none" }}><table className="kt-t"><thead><tr><th>Subject</th><th>Assessments</th><th>Total (of 100)</th><th>Rating</th></tr></thead>
            <tbody>{r.subjects.map((s: any) => (
              <tr key={s.code}><td><b>{s.subject}</b></td>
                <td><div className="rc-chips">{s.assessments.map((a: any) => <span key={a.name}>{a.name}: {a.score === null ? "–" : Number(a.score)}/{Number(a.max)}</span>)}</div></td>
                <td><b>{s.scaled === null ? "–" : Number(s.scaled).toFixed(1)}</b></td>
                <td>{s.rating ? <Badge kind={rateKind(Number(s.scaled))}>{s.rating}</Badge> : "–"}</td></tr>))}</tbody></table></div>
          <div className="rc-sum">
            <div><b>{r.average ?? "–"}</b>Average{r.all_published ? "" : " (published subjects)"}</div>
            <div><b>{r.rating ?? "–"}</b>Overall rating</div>
            <div><b>{r.rank ? `${r.rank} of ${r.section_size}` : "–"}</b>{r.rank ? "Section rank" : "Rank appears when every subject is published"}</div></div>
          <p className="ap-empty" style={{ marginTop: 14, fontSize: 13 }}>A dash means that assessment has not been graded. Percentages use only the assessments graded so far.</p>
        </div>)}
    </Page>
  );
}
