import { useState, type InputHTMLAttributes, type ReactNode } from "react";
export const Icon = ({ n, size }: { n: string; size?: number }) => (
  <svg className="ic" style={size ? { fontSize: size } : undefined} aria-hidden="true"><use href={`#i-${n}`} /></svg>
);
export const Logo = () => (
  <span className="logo"><i aria-hidden="true"><Icon n="cap" /></i>EduRecord</span>
);
export function Field({ label, error, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <div className="ap-field">
      <label htmlFor={p.id}>{label}</label>
      <input className="ap-inp" {...p} aria-invalid={error ? true : undefined} />
      {error && <small className="ap-ferr">{error}</small>}
    </div>
  );
}
export function PasswordField({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="ap-field">
      <label htmlFor={p.id}>{label}</label>
      <div className="ap-pw">
        <input className="ap-inp" {...p} type={show ? "text" : "password"} />
        <button type="button" className="ap-eye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"}>{show ? "Hide" : "Show"}</button>
      </div>
    </div>
  );
}
export const ErrorBox = ({ children }: { children: ReactNode }) => <div className="ap-err" role="alert">{children}</div>;
export const OkBox = ({ children }: { children: ReactNode }) => <div className="ap-ok" role="status">{children}</div>;
export const Spinner = () => <span className="ap-spin" role="status" aria-label="Loading" />;
