import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { PasswordField, ErrorBox, Spinner } from "../components/ui";
import AuthLayout from "./AuthLayout";

// Used for both the forced first-login change (/change-password) and the emailed reset link (/reset).
export default function SetPassword({ mode }: { mode: "first" | "reset" }) {
  const { ready, session, profile, recovery, refresh, signOut } = useAuth();
  const nav = useNavigate();
  const [pw, setPw] = useState(""); const [pw2, setPw2] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  if (!ready) return <AuthLayout title="One moment"><Spinner /></AuthLayout>;
  if (!session) return <Navigate to={mode === "reset" ? "/forgot" : "/login"} replace />;
  if (mode === "first" && profile && !profile.must_change_password) return <Navigate to="/app" replace />;
  if (mode === "reset" && !recovery && !profile) return <Navigate to="/forgot" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    if (pw.length < 8) return setError("Use at least 8 characters.");
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return setError("Include at least one letter and one number.");
    if (pw !== pw2) return setError("The two passwords do not match.");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    if (err) { setBusy(false); return setError(err.message.includes("same") ? "Choose a password you have not used before." : "Could not change the password. Please try again."); }
    await supabase.rpc("complete_password_change");
    await refresh(); setBusy(false); nav("/app", { replace: true });
  };
  return (
    <AuthLayout title={mode === "first" ? "Choose your own password" : "Choose a new password"}
      intro={mode === "first" ? "Your director gave you a temporary password. Set a private one to continue." : "Pick a new password for your account."}>
      <form onSubmit={submit} noValidate>
        <PasswordField id="pw" label="New password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <PasswordField id="pw2" label="Repeat new password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {error && <ErrorBox>{error}</ErrorBox>}
        <button className="btn btn-c ap-full" disabled={busy}>{busy ? <Spinner /> : "Save password"}</button>
      </form>
      <p className="ap-links">{mode === "first" ? <button type="button" className="linkbtn" onClick={() => void signOut()}>Sign out</button> : <Link to="/login">← Back to sign in</Link>}</p>
    </AuthLayout>
  );
}
