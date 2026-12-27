import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Field, ErrorBox, OkBox, Spinner } from "../components/ui";
import AuthLayout from "./AuthLayout";

export default function Forgot() {
  const [email, setEmail] = useState(""); const [done, setDone] = useState(false);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    setBusy(true);
    await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/reset` });
    setBusy(false); setDone(true); // same message whether or not the account exists
  };
  return (
    <AuthLayout title="Reset your password" intro="We will email you a link to choose a new password.">
      {done ? <OkBox>If an account exists for that email, a reset link is on its way. Check your inbox. You can also ask your director to reset it for you.</OkBox> : (
        <form onSubmit={submit} noValidate>
          <Field id="email" label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <ErrorBox>{error}</ErrorBox>}
          <button className="btn btn-c ap-full" disabled={busy}>{busy ? <Spinner /> : "Send reset link"}</button>
        </form>)}
      <p className="ap-links"><Link to="/login">Back to sign in</Link></p>
    </AuthLayout>
  );
}
