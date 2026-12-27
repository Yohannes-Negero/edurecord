import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { supabase, configured } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { Field, PasswordField, ErrorBox, Spinner } from "../components/ui";
import AuthLayout from "./AuthLayout";

export default function Login() {
  const { session, profile, notice, clearNotice } = useAuth();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  if (session && profile) return <Navigate to="/app" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); clearNotice(); setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (!password) return setError("Enter your password.");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setBusy(false);
    if (err) setError(err.status === 429 ? "Too many attempts. Please wait a minute and try again." : "Incorrect email or password.");
  };
  return (
    <AuthLayout title="Welcome back" intro="Sign in with the email your school gave you.">
      {!configured && <ErrorBox>The website is not connected to its database yet.</ErrorBox>}
      {notice && <div className="banner" role="status" style={{ marginBottom: 16 }}>{notice}</div>}
      <form onSubmit={submit} noValidate>
        <Field id="email" label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordField id="password" label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <ErrorBox>{error}</ErrorBox>}
        <button className="btn btn-c ap-full" disabled={busy}>{busy ? <Spinner /> : "Sign in"}</button>
      </form>
      <p className="ap-links"><Link to="/forgot">Forgot your password?</Link></p>
      <p className="ap-small">No account? Accounts are created by your school director.</p>
    </AuthLayout>
  );
}
