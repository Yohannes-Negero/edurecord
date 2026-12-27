import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useState } from "react";
import { useSeen } from "../../lib/seen";
import { Badge, FormModal, Page, errMsg, must, sendNotify, useConfirm, useList, useToast } from "../../components/kit";

const AUD: Record<string, string> = { all: "Everyone", students: "Students", teachers: "Teachers", parents: "Parents" };

export default function Announcements() {
  const { profile } = useAuth(); const prev = useSeen("announcements_seen_at"); const toast = useToast(), confirm = useConfirm();
  const { rows, loading, reload } = useList(() => must(supabase.from("announcements").select("*, profiles!author_id(full_name)").order("created_at", { ascending: false }).limit(100)));
  const [add, setAdd] = useState(false);
  const save = async (v: Record<string, string>) => {
    const { data, error } = await supabase.from("announcements").insert({ title: v.title.trim(), body: v.body.trim(), audience: v.audience, author_id: profile!.id }).select("id").single();
    if (error) return errMsg(error); toast("Announcement posted"); reload();
    if (v.email === "yes" && data) void sendNotify({ kind: "announcement", id: data.id }, toast);
    return null;
  };
  const del = async (r: any) => {
    if (!(await confirm({ title: "Delete announcement?", text: "It will disappear for everyone.", ok: "Delete", danger: true }))) return;
    const { error } = await supabase.from("announcements").delete().eq("id", r.id);
    if (error) toast(errMsg(error, "delete"), "err"); else { toast("Deleted"); reload(); }
  };
  return (
    <Page title="Announcements" sub="Post news for everyone, or only for students or teachers." actions={<button className="btn btn-c" onClick={() => setAdd(true)}>New announcement</button>}>
      {loading && <p>Loading…</p>}
      {!loading && rows.length === 0 && <div className="t ap-panel"><p className="ap-empty">No announcements yet.</p></div>}
      {rows.map((r: any) => (
        <article key={r.id} className="t kt-card ap-panel">
          <div className="kt-row"><h3>{r.title}</h3><div className="kt-acts">{r.author_id !== profile!.id && new Date(r.created_at).getTime() > prev && <Badge kind="lock">New</Badge>}<Badge kind="warn">{AUD[r.audience]}</Badge></div></div>
          <p className="kt-msg" style={{ margin: "10px 0" }}>{r.body}</p>
          <div className="kt-row"><span className="ap-empty">{r.profiles?.full_name} · {new Date(r.created_at).toLocaleString()}</span>
            <button className="btn btn-w kt-mini" onClick={() => del(r)}>Delete</button></div>
        </article>))}
      {add && <FormModal title="New announcement" saveLabel="Post" onClose={() => setAdd(false)} onSave={save} initial={{ audience: "all", email: "yes" }}
        fields={[{ k: "title", label: "Title", required: true, max: 140, full: true },
          { k: "audience", label: "Who should see it?", type: "select", required: true, options: [{ v: "all", l: "Everyone" }, { v: "students", l: "Students only" }, { v: "teachers", l: "Teachers only" }, { v: "parents", l: "Parents only" }] },
          { k: "body", label: "Message", type: "textarea", required: true, max: 5000 },
          { k: "email", label: "Also send by email?", type: "select", required: true, options: [{ v: "yes", l: "Yes, email them too" }, { v: "no", l: "No, portal only" }], hint: "People can switch emails off in their profile." }]} />}
    </Page>
  );
}
