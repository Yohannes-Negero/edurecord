import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useSeen } from "../../lib/seen";
import { Badge, FormModal, Page, errMsg, must, useList, useToast } from "../../components/kit";

export default function MySupport() {
  const { profile } = useAuth(); const prev = useSeen("tickets_seen_at"); const toast = useToast(); const [add, setAdd] = useState(false);
  const { rows, loading, reload } = useList(() => must(supabase.from("support_tickets").select("*").eq("user_id", profile!.id).order("created_at", { ascending: false })));
  const save = async (v: Record<string, string>) => {
    const { error } = await supabase.from("support_tickets").insert({ user_id: profile!.id, subject: v.subject.trim(), message: v.message.trim() });
    if (error) return errMsg(error); toast("Your message was sent to the school office"); reload(); return null;
  };
  return (
    <Page title="Support" sub="Ask the school office a question. Replies appear here." actions={<button className="btn btn-c" onClick={() => setAdd(true)}>New message</button>}>
      {loading && <p>Loading…</p>}
      {!loading && rows.length === 0 && <div className="t ap-panel"><p className="ap-empty">You have not sent any messages.</p></div>}
      {rows.map((r: any) => (
        <article key={r.id} className="t kt-card ap-panel">
          <div className="kt-row"><h3>{r.subject}</h3><div className="kt-acts">{r.replied_at && new Date(r.replied_at).getTime() > prev && <Badge kind="lock">New reply</Badge>}<Badge kind={r.status === "open" ? "warn" : r.status === "answered" ? "ok" : "off"}>{r.status}</Badge></div></div>
          <p className="kt-msg" style={{ margin: "10px 0" }}>{r.message}</p>
          {r.reply && <div className="t kt-msg" style={{ padding: 14, boxShadow: "none", background: "var(--tint, #F3EBDC)" }}><b>Reply from the school:</b><br />{r.reply}</div>}
          <span className="ap-empty">Sent {new Date(r.created_at).toLocaleString()}</span>
        </article>))}
      {add && <FormModal title="New message" saveLabel="Send" onClose={() => setAdd(false)} onSave={save}
        fields={[{ k: "subject", label: "Subject", required: true, max: 140, full: true }, { k: "message", label: "Message", type: "textarea", required: true, max: 3000 }]} />}
    </Page>
  );
}
