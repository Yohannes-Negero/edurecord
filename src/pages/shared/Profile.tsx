import { useState, type FormEvent } from "react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useAvatar } from "../../lib/avatar";
import { Field, ErrorBox, Spinner } from "../../components/ui";
import { Page, errMsg, useToast } from "../../components/kit";

const PHONE = /^[0-9+() -]{6,20}$/;
export default function Profile() {
  const { profile, role, refresh } = useAuth(); const toast = useToast();
  const [phone, setPhone] = useState(profile!.phone ?? ""); const [mail, setMail] = useState(profile!.email_notifications); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const url = useAvatar(profile!.avatar_path);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    if (phone && !PHONE.test(phone)) return setErr("Phone can contain digits, spaces, + ( ) and -.");
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ phone: phone.trim() || null, email_notifications: mail }).eq("id", profile!.id);
    setBusy(false); if (error) setErr(errMsg(error)); else { toast("Profile saved"); void refresh(); }
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return toast("Choose a JPG, PNG or WebP image.", "err");
    if (f.size > 2 * 1024 * 1024) return toast("The photo must be smaller than 2 MB.", "err");
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
    const path = `${profile!.id}/avatar-${Date.now()}.${ext}`;
    const up = await supabase.storage.from("avatars").upload(path, f, { contentType: f.type });
    if (up.error) return toast("Could not upload the photo.", "err");
    const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile!.id);
    if (error) return toast(errMsg(error), "err");
    if (profile!.avatar_path) await supabase.storage.from("avatars").remove([profile!.avatar_path]);
    toast("Photo updated"); void refresh();
  };
  return (
    <Page title="My profile" sub="You can change your phone number and photo. Ask a director to change anything else.">
      <div className="t ap-panel" style={{ maxWidth: 560 }}>
        <div className="kt-row" style={{ justifyContent: "flex-start", gap: 20, marginBottom: 20 }}>
          <span className="ap-av ap-av-lg" aria-hidden="true">{url ? <img src={url} alt="" /> : profile!.full_name[0]}</span>
          <div><h3 style={{ margin: 0 }}>{profile!.full_name}</h3><span className="ap-empty" style={{ textTransform: "capitalize" }}>{role}</span><br />
            <label className="btn btn-w kt-mini" style={{ marginTop: 10, cursor: "pointer" }}>Change photo
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
        </div>
        <form onSubmit={save} noValidate>
          <Field id="phone" label="Phone" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
          <label className="kt-check" style={{ margin: "4px 0 18px" }}><input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} /> Email me about announcements, support replies and published results</label>
          {err && <ErrorBox>{err}</ErrorBox>}
          <button className="btn btn-c" disabled={busy}>{busy ? <Spinner /> : "Save"}</button>
        </form>
      </div>
    </Page>
  );
}
