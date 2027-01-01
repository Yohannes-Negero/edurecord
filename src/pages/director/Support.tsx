import { useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { Who, Badge, Modal, Page, Sel, Table, errMsg, must, sendNotify, useList, useToast } from "../../components/kit";

export default function Support() {
  const { profile } = useAuth(); const toast = useToast();
  const [status, setStatus] = useState("open"); const [open, setOpen] = useState<any | null>(null);
  const { rows, loading, reload } = useList(async () => {
    let q = supabase.from("support_tickets").select("*, profiles!user_id(full_name)").order("created_at", { ascending: false }).limit(100);
    if (status) q = q.eq("status", status as any); return must(q);
  }, [status]);
  const send = async (text: string, close: boolean) => {
    const { error } = await supabase.from("support_tickets").update({ reply: text.trim(), status: close ? "closed" : "answered", replied_by: profile!.id, replied_at: new Date().toISOString() }).eq("id", open.id);
    if (error) { toast(errMsg(error), "err"); return; } toast(close ? "Ticket closed" : "Reply sent"); void sendNotify({ kind: "ticket_reply", id: open.id }, toast); setOpen(null); reload();
  };
  return (
    <Page title="Support inbox" sub="Questions from teachers and students.">
      <div className="kt-bar"><Sel label="Status" value={status} onChange={setStatus} all="All tickets" options={[{ v: "open", l: "Open" }, { v: "answered", l: "Answered" }, { v: "closed", l: "Closed" }]} /></div>
      <Table loading={loading} rows={rows} empty="No tickets here." cols={[
        { h: "From", r: (r) => <Who name={r.profiles?.full_name ?? "?"} /> }, { h: "Subject", r: (r) => r.subject },
        { h: "Status", r: (r) => <Badge kind={r.status === "open" ? "warn" : r.status === "answered" ? "ok" : "off"}>{r.status}</Badge> },
        { h: "Sent", r: (r) => new Date(r.created_at).toLocaleString() },
        { h: "", r: (r) => <button className="btn btn-w kt-mini" onClick={() => setOpen(r)}>{r.status === "open" ? "Reply" : "View"}</button> }]} />
      {open && <TicketModal ticket={open} onSend={send} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function TicketModal({ ticket, onSend, onClose }: { ticket: any; onSend: (t: string, close: boolean) => void; onClose: () => void }) {
  const [text, setText] = useState(ticket.reply ?? ""); const [err, setErr] = useState("");
  const go = (close: boolean) => { if (!text.trim()) return setErr("Write a reply first."); onSend(text, close); };
  return (
    <Modal title={ticket.subject} onClose={onClose}>
      <p className="ap-empty" style={{ marginBottom: 8 }}>From <b>{ticket.profiles?.full_name}</b> · {new Date(ticket.created_at).toLocaleString()}</p>
      <div className="t kt-msg" style={{ padding: 16, boxShadow: "none", marginBottom: 18 }}>{ticket.message}</div>
      <div className="ap-field"><label htmlFor="rp">Your reply</label><textarea id="rp" className="ap-inp" maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} /></div>
      {err && <div className="ap-err" role="alert">{err}</div>}
      <div className="kt-actions"><button className="btn btn-w" onClick={() => go(true)}>Reply and close</button><button className="btn btn-c" onClick={() => go(false)}>Send reply</button></div>
    </Modal>
  );
}
