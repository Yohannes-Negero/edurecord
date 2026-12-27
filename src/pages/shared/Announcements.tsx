import { supabase } from "../../lib/supabase";
import { Badge, Page, must, useList } from "../../components/kit";
import { useSeen } from "../../lib/seen";
const AUD: Record<string, string> = { all: "Everyone", students: "Students", teachers: "Teachers", parents: "Parents" };
export default function AnnouncementsView() {
  const prev = useSeen("announcements_seen_at");
  const { rows, loading } = useList(() => must(supabase.from("announcements").select("id,title,body,audience,created_at,profiles!author_id(full_name)").order("created_at", { ascending: false }).limit(50)));
  return (
    <Page title="Announcements" sub="News from your school.">
      {loading && <p>Loading…</p>}
      {!loading && rows.length === 0 && <div className="t ap-panel"><p className="ap-empty">No announcements yet.</p></div>}
      {rows.map((r: any) => (
        <article key={r.id} className="t kt-card ap-panel">
          <div className="kt-row"><h3>{r.title}</h3><div className="kt-acts">{new Date(r.created_at).getTime() > prev && <Badge kind="lock">New</Badge>}<Badge kind="warn">{AUD[r.audience]}</Badge></div></div>
          <p className="kt-msg" style={{ margin: "10px 0" }}>{r.body}</p>
          <span className="ap-empty">{r.profiles?.full_name ?? "School office"} · {new Date(r.created_at).toLocaleString()}</span>
        </article>))}
    </Page>
  );
}
