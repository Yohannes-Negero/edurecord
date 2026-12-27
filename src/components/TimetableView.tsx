import { useList } from "./kit";
import { supabase } from "../lib/supabase";

export type TTPeriod = { id: string; label: string; starts: string; ends: string; is_break: boolean };
export type TTSlot = { weekday: number; period_id: string; subject: string; section: string | null; teacher: string | null; room: string | null };
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const todayNo = () => new Date().getDay() || 7;

export function TimetableView({ periods, slots }: { periods: TTPeriod[]; slots: TTSlot[] }) {
  const days = slots.some((s) => s.weekday === 6) ? 6 : 5, today = todayNo();
  if (!periods.length) return <div className="t ap-panel"><p className="ap-empty">The school has not set up the timetable yet.</p></div>;
  return (
    <div className="tt-wrap"><table className="tt"><thead><tr><th>Period</th>{DAYS.slice(0, days).map((d, i) => <th key={d} className={i + 1 === today ? "tt-today" : ""}>{d}</th>)}</tr></thead>
      <tbody>{periods.map((p) => p.is_break
        ? <tr key={p.id} className="tt-break"><td colSpan={days + 1}>{p.label} · {p.starts}–{p.ends}</td></tr>
        : <tr key={p.id}><th scope="row"><b>{p.label}</b><small>{p.starts}–{p.ends}</small></th>
          {DAYS.slice(0, days).map((d, i) => { const s = slots.find((x) => x.weekday === i + 1 && x.period_id === p.id);
            return <td key={d} className={i + 1 === today ? "tt-today" : ""}>{s ? <div className="tt-c"><b>{s.subject}</b><span>{s.section ?? s.teacher}</span>{s.room && <em>{s.room}</em>}</div> : null}</td>; })}</tr>)}</tbody></table></div>
  );
}

/** "Today's classes" card for the dashboards of teachers, students and parents. Shows nothing until a timetable exists. */
export function TodayPanel({ studentId }: { studentId?: string }) {
  const { rows } = useList(async () => { const { data, error } = await supabase.rpc("my_timetable", { p_student: studentId ?? null }); if (error) throw error; return [data]; }, [studentId]);
  const d: { periods: TTPeriod[]; slots: TTSlot[] } | undefined = rows[0];
  if (!d || !d.periods.length) return null;
  const today = todayNo(), mine = d.periods.filter((p) => !p.is_break).map((p) => ({ p, s: d.slots.find((x) => x.weekday === today && x.period_id === p.id) })).filter((x) => x.s);
  return (
    <div className="t ap-panel" style={{ marginBottom: 22 }}><h3>Today’s classes<span className="sub">{DAYS[today - 1]}</span></h3>
      {mine.length === 0 ? <p className="ap-empty">{today > 5 ? "No classes today." : "No classes are scheduled for today."}</p> :
        <ul className="ap-log">{mine.map(({ p, s }) => <li key={p.id}><span><b>{s!.subject}</b> <span className="ap-empty">· {s!.section ?? s!.teacher}{s!.room ? ` · ${s!.room}` : ""}</span></span><time>{p.starts}–{p.ends}</time></li>)}</ul>}</div>
  );
}
