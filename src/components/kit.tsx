import { Link } from "react-router-dom";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "../lib/supabase";
import { ErrorBox, Icon, Spinner } from "./ui";

/* ---------- errors, data helpers ---------- */
export function errMsg(e: any, verb = "save"): string {
  const m = String(e?.message ?? e ?? ""), c = e?.code;
  if (c === "23503") return verb === "delete"
    ? "This record is in use by other records (for example enrolments, assignments or scores), so it cannot be deleted. Remove or deactivate those first."
    : "A linked record is missing or still in use.";
  if (c === "23505") return "That already exists (a duplicate name, code or combination).";
  if (c === "23514") return "Some values are not allowed. Check the fields and try again.";
  if (c === "42501" || /row-level security|permission denied/i.test(m)) return "You do not have permission to do that.";
  if (c === "P0001") return m;
  return "Something went wrong. Please try again.";
}
export async function must<T = any>(p: PromiseLike<{ data: T[] | null; error: any }>): Promise<T[]> {
  const { data, error } = await p; if (error) throw error; return data ?? [];
}
export const secLabel = (s: any) => s ? `Grade ${s.grade}${s.stream ? (s.stream === "natural" ? " Natural" : " Social") : ""} · ${s.name}` : "";
export async function callAdmin(body: Record<string, unknown>): Promise<{ data?: any; error?: string }> {
  const { data, error } = await supabase.functions.invoke("admin-users", { body });
  if (error) {
    let msg = "Could not reach the account service. Check that the admin-users function is deployed.";
    try { const j = await (error as any).context.json(); if (j?.error) msg = j.error; } catch { /* keep default */ }
    return { error: msg };
  }
  return { data };
}
export function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}
export function useList(fn: () => Promise<any[]>, deps: unknown[] = []) {
  const [rows, setRows] = useState<any[]>([]); const [loading, setLoading] = useState(true); const [n, setN] = useState(0);
  const toast = useToast();
  useEffect(() => {
    let off = false; setLoading(true);
    fn().then((r) => { if (!off) { setRows(r); setLoading(false); } })
      .catch((e) => { if (!off) { toast(errMsg(e, "load"), "err"); setLoading(false); } });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, ...deps]);
  return { rows, loading, reload: () => setN((x) => x + 1) };
}

/* ---------- toast + confirm ---------- */
const ToastCtx = createContext<(m: string, k?: "ok" | "err") => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; m: string; k: string }[]>([]);
  const push = useCallback((m: string, k: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random(); setItems((x) => [...x, { id, m, k }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 5500);
  }, []);
  return <ToastCtx.Provider value={push}>{children}<div className="kt-wrap" aria-live="polite">{items.map((i) => <div key={i.id} className={"kt " + i.k}>{i.m}</div>)}</div></ToastCtx.Provider>;
}
type ConfirmOpts = { title: string; text: string; ok?: string; danger?: boolean };
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<(ConfirmOpts & { res: (v: boolean) => void }) | null>(null);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((res) => setSt({ ...o, res })), []);
  const done = (v: boolean) => { st?.res(v); setSt(null); };
  return <ConfirmCtx.Provider value={ask}>{children}
    {st && <Modal title={st.title} onClose={() => done(false)} small><p>{st.text}</p>
      <div className="kt-actions"><button className="btn btn-w" onClick={() => done(false)}>Cancel</button>
        <button className={"btn " + (st.danger ? "btn-d2" : "btn-c")} onClick={() => done(true)}>{st.ok ?? "Confirm"}</button></div></Modal>}
  </ConfirmCtx.Provider>;
}

/* ---------- layout pieces ---------- */
export function Modal({ title, onClose, children, small }: { title: string; onClose: () => void; children: ReactNode; small?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  return (
    <dialog ref={ref} className={"kt-dlg" + (small ? " sm" : "")} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="kt-dh"><h2>{title}</h2><button className="sq" onClick={onClose} aria-label="Close">✕</button></div>
      <div className="kt-db">{children}</div>
    </dialog>
  );
}
export const Page = ({ title, sub, actions, back, children }: { title: string; sub?: string; actions?: ReactNode; back?: { to: string; label: string }; children: ReactNode }) => (
  <>{back && <Link className="back" to={back.to}>← {back.label}</Link>}
    <div className="kt-ph"><div><h1 className="ap-h1" style={{ marginBottom: 6 }}>{title}</h1>{sub && <p className="ap-sub" style={{ marginBottom: 0 }}>{sub}</p>}</div><div className="kt-acts">{actions}</div></div>{children}</>
);
export function Tabs({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) {
  return <div className="kt-tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className="kt-tab" onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export const Badge = ({ kind, children }: { kind: "ok" | "off" | "warn" | "lock"; children: ReactNode }) => <span className={"kt-badge b-" + kind}>{children}</span>;
export type Col = { h: string; r: (x: any) => ReactNode; cls?: string };
export function Table({ cols, rows, loading, empty, nowrap }: { cols: Col[]; rows: any[]; loading?: boolean; empty: string; nowrap?: boolean }) {
  return (
    <div className="kt-tw"><table className={"kt-t" + (nowrap ? " kt-nw" : "")}><thead><tr>{cols.map((c) => <th key={c.h} className={c.cls}>{c.h}</th>)}</tr></thead>
      <tbody>{loading ? <tr><td colSpan={cols.length} className="kt-empty"><Spinner /></td></tr>
        : rows.length === 0 ? <tr><td colSpan={cols.length} className="kt-empty"><span className="kt-ei"><Icon n="book" /></span><div>{empty}</div></td></tr>
        : rows.map((r, i) => <tr key={r.id ?? i}>{cols.map((c) => <td key={c.h} className={c.cls}>{c.r(r)}</td>)}</tr>)}</tbody></table></div>
  );
}
/** A compact "Actions" menu for table rows. */
export function RowMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key); window.addEventListener("scroll", close, true); window.addEventListener("resize", close);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [pos]);
  return (
    <div className="rm" ref={ref}>
      <button className="btn btn-w kt-mini" aria-haspopup="menu" aria-expanded={!!pos} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPos(pos ? null : { top: r.bottom + 6, left: Math.max(8, r.right - 190) }); }}>Actions ▾</button>
      {pos && <div className="rm-m" role="menu" style={{ top: pos.top, left: pos.left }}>{items.map((i) => <button key={i.label} role="menuitem" className={i.danger ? "danger" : ""} onClick={() => { setPos(null); i.onClick(); }}>{i.label}</button>)}</div>}
    </div>
  );
}

export function Pager({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  return <div className="kt-pg"><span>{total} in total</span><div className="kt-acts">
    <button className="btn btn-w kt-mini" disabled={page <= 0} onClick={() => onPage(page - 1)}>Previous</button>
    <span style={{ alignSelf: "center" }}>Page {page + 1} of {pages}</span>
    <button className="btn btn-w kt-mini" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>Next</button></div></div>;
}
export const Sel = ({ value, onChange, options, label, all }: { value: string; onChange: (v: string) => void; options: { v: string; l: string }[]; label: string; all?: string }) => (
  <select className="ap-inp" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
    {all !== undefined && <option value="">{all}</option>}{options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
);

/* ---------- generic form dialog ---------- */
export type FieldDef = { k: string; label: string; type?: "text" | "date" | "time" | "email" | "select" | "textarea"; options?: { v: string; l: string }[]; required?: boolean; show?: (v: Record<string, string>) => boolean; max?: number; hint?: string; full?: boolean };
export function FormModal({ title, fields, initial, onSave, onClose, saveLabel }: {
  title: string; fields: FieldDef[]; initial?: Record<string, string>; saveLabel?: string; onClose: () => void;
  onSave: (v: Record<string, string>) => Promise<string | null>;
}) {
  const [v, setV] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(fields.map((f) => [f.k, ""])), ...initial }));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    for (const f of fields) { if (f.show && !f.show(v)) continue; if (f.required && !v[f.k].trim()) return setErr(`${f.label} is required.`); }
    setBusy(true); const m = await onSave(v); setBusy(false); if (m) setErr(m); else onClose();
  };
  const set = (k: string, x: string) => setV((s) => ({ ...s, [k]: x }));
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="kt-grid">{fields.filter((f) => !f.show || f.show(v)).map((f) => (
          <div key={f.k} className={"ap-field" + (f.full || f.type === "textarea" ? " full" : "")}>
            <label htmlFor={"f-" + f.k}>{f.label}{f.required ? " *" : ""}</label>
            {f.type === "select" ? <select id={"f-" + f.k} className="ap-inp" value={v[f.k]} onChange={(e) => set(f.k, e.target.value)}>
              <option value="">Select…</option>{f.options!.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
              : f.type === "textarea" ? <textarea id={"f-" + f.k} className="ap-inp" maxLength={f.max} value={v[f.k]} onChange={(e) => set(f.k, e.target.value)} />
              : <input id={"f-" + f.k} className="ap-inp" type={f.type ?? "text"} maxLength={f.max} value={v[f.k]} onChange={(e) => set(f.k, e.target.value)} />}
            {f.hint && <small className="ap-hint">{f.hint}</small>}
          </div>))}</div>
        {err && <ErrorBox>{err}</ErrorBox>}
        <div className="kt-actions"><button type="button" className="btn btn-w" onClick={onClose}>Cancel</button>
          <button className="btn btn-c" disabled={busy}>{busy ? <Spinner /> : saveLabel ?? "Save"}</button></div>
      </form>
    </Modal>
  );
}
export function SecretModal({ name, email, pw, onClose }: { name: string; email?: string; pw: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Modal title="Temporary password" onClose={onClose} small>
      <p><b>{name}</b>{email ? ` (${email})` : ""}</p>
      <div className="kt-secret">{pw}</div>
      <p className="ap-small" style={{ textAlign: "left" }}>This is shown <b>only once</b>. Give it to the person privately. They must choose their own password the first time they sign in.</p>
      <div className="kt-actions">
        <button className="btn btn-w" onClick={async () => { try { await navigator.clipboard.writeText(pw); setCopied(true); } catch { /* ignore */ } }}>{copied ? "Copied" : "Copy"}</button>
        <button className="btn btn-c" onClick={onClose}>Done</button></div>
    </Modal>
  );
}

export const rate = (n: number) => (n >= 90 ? "Excellent" : n >= 80 ? "Very Good" : n >= 70 ? "Good" : n >= 60 ? "Satisfactory" : n >= 50 ? "Pass" : "Fail");
export const rateKind = (n: number): "ok" | "warn" | "off" | "lock" => (n >= 80 ? "ok" : n >= 60 ? "warn" : n >= 50 ? "off" : "lock");
export const one = (x: any) => (Array.isArray(x) ? x[0] : x) ?? null;

/** Asks the server to email people about something that was just saved. The app keeps working if email is not set up. */
export async function sendNotify(body: Record<string, unknown>, toast: (m: string, k?: "ok" | "err") => void) {
  const { data, error } = await supabase.functions.invoke("notify", { body });
  if (error) { toast("Saved. The email notification could not be sent (is the notify function deployed?).", "err"); return; }
  if (!data || data.configured === false) return;
  if (data.error) { toast(`Saved. Emails were not sent: ${data.error}.`, "err"); return; }
  if (data.sent > 0) toast(`Emailed ${data.sent} ${data.sent === 1 ? "person" : "people"}${data.stopped ? `, then stopped because ${data.stopped}. Everyone can still see it in the portal` : ""}.`, data.stopped ? "err" : "ok");
  else if (data.stopped) toast(`Saved. No emails were sent because ${data.stopped}. Everyone can still see it in the portal.`, "err");
}

const PAL = ["#2457D6", "#0891B2", "#0E8F6E", "#B7791F", "#C0341D", "#475569"];
/** Round avatar with the person's initials and a colour that stays the same for the same name. */
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const ini = (name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const c = PAL[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % PAL.length];
  return <span className="av" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.38, background: `color-mix(in srgb, ${c} 16%, transparent)`, color: c }}>{ini}</span>;
}
export const Who = ({ name, sub }: { name: string; sub?: string }) => <span className="who"><Avatar name={name} /><span><b>{name}</b>{sub && <small>{sub}</small>}</span></span>;
/** The welcome banner at the top of each dashboard. */
export function Banner({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="bn"><div className="bn-in">
      <div><div className="bn-date">{new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      <div className="bn-act">{children}</div></div></div>
  );
}
