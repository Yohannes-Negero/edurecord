import { useEffect, useState } from "react";
export const RATING_COLORS: Record<string, string> = { Excellent: "#0E8F6E", "Very Good": "#2457D6", Good: "#0891B2", Satisfactory: "#E8A317", Pass: "#94A3B8", Fail: "#C0341D" };
type Datum = { label: string; value: number; color?: string };

/** Vertical bars with value labels. */
export function Columns({ data, height = 190, unit = "" }: { data: Datum[]; height?: number; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value)), w = 64, pad = 28, H = height;
  return (
    <svg viewBox={`0 0 ${data.length * w} ${H + 34}`} className="ch" role="img" aria-label={data.map((d) => `${d.label}: ${d.value}${unit}`).join(", ")}>
      {data.map((d, i) => {
        const bh = Math.round(((H - pad) * d.value) / max), x = i * w + 14, y = H - bh;
        return (
          <g key={d.label}><title>{`${d.label}: ${d.value}${unit}`}</title>
            <rect x={x} y={H - (H - pad)} width={w - 28} height={H - pad} rx={6} fill="var(--tint)" opacity={0.55} />
            <rect className="ch-bar" x={x} y={y} width={w - 28} height={Math.max(bh, d.value > 0 ? 4 : 0)} rx={6} fill={d.color ?? "#2457D6"} />
            <text x={x + (w - 28) / 2} y={Math.max(y - 6, 12)} textAnchor="middle" className="ch-v">{d.value}{unit}</text>
            <text x={x + (w - 28) / 2} y={H + 18} textAnchor="middle" className="ch-l">{d.label.length > 9 ? d.label.slice(0, 8) + "…" : d.label}</text></g>);
      })}
    </svg>
  );
}

/** Horizontal bars; optional marker (for example a class average). */
export function BarList({ rows, max = 100, suffix = "" }: { rows: { label: string; value: number; color?: string; marker?: number | null }[]; max?: number; suffix?: string }) {
  return (
    <div className="bl">{rows.map((r) => (
      <div key={r.label} className="bl-row" title={r.marker != null ? `Class average ${r.marker}${suffix}` : undefined}>
        <span className="bl-l">{r.label}</span>
        <div className="bl-t"><i style={{ width: Math.min(100, (r.value / max) * 100) + "%", background: r.color ?? "linear-gradient(90deg,#2457D6,#0891B2)" }} />
          {r.marker != null && <b className="bl-m" style={{ left: Math.min(100, (r.marker / max) * 100) + "%" }} aria-hidden="true" />}</div>
        <span className="bl-v">{r.value}{suffix}</span></div>))}</div>
  );
}

export function Donut({ parts, center, sub }: { parts: Datum[]; center: string; sub?: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0), R = 52, C = 2 * Math.PI * R; let off = 0;
  return (
    <div className="dn">
      <svg viewBox="0 0 140 140" className="dn-svg" role="img" aria-label={parts.map((p) => `${p.label}: ${p.value}`).join(", ")}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--tint)" strokeWidth="18" />
        {total > 0 && parts.map((p) => { const len = (p.value / total) * C; const el = (
          <circle key={p.label} cx="70" cy="70" r={R} fill="none" stroke={p.color} strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"><title>{`${p.label}: ${p.value}`}</title></circle>); off += len; return el; })}
        <text x="70" y="68" textAnchor="middle" className="dn-c">{center}</text>{sub && <text x="70" y="86" textAnchor="middle" className="ch-l">{sub}</text>}
      </svg>
      <ul className="dn-leg">{parts.map((p) => <li key={p.label}><i style={{ background: p.color }} />{p.label}<b>{p.value}</b></li>)}</ul>
    </div>
  );
}

export function Line({ points, max = 100 }: { points: { label: string; value: number }[]; max?: number }) {
  const W = 420, H = 170, px = 36, py = 22, n = points.length;
  const min = Math.max(0, Math.floor((Math.min(...points.map((p) => p.value)) - 10) / 10) * 10);
  const X = (i: number) => (n === 1 ? W / 2 : px + (i * (W - 2 * px)) / (n - 1)), Y = (v: number) => H - py - ((H - 2 * py) * (Math.min(v, max) - min)) / (max - min);
  const path = points.map((p, i) => `${i ? "L" : "M"}${X(i)},${Y(p.value)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H + 24}`} className="ch" role="img" aria-label={points.map((p) => `${p.label}: ${p.value}`).join(", ")}>
      {[min, Math.round((min + max) / 2), max].map((g) => <g key={g}><line x1={px} x2={W - px} y1={Y(g)} y2={Y(g)} stroke="var(--line)" /><text x={px - 8} y={Y(g) + 4} textAnchor="end" className="ch-l">{g}</text></g>)}
      {n > 1 && <path d={path} fill="none" stroke="#2457D6" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
      {points.map((p, i) => <g key={p.label}><title>{`${p.label}: ${p.value}`}</title><circle cx={X(i)} cy={Y(p.value)} r="6" fill="var(--surface)" stroke="#2457D6" strokeWidth="3" />
        <text x={X(i)} y={Y(p.value) - 12} textAnchor="middle" className="ch-v">{p.value}</text><text x={X(i)} y={H + 14} textAnchor="middle" className="ch-l">{p.label}</text></g>)}
    </svg>
  );
}

export function Meter({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div><div className="mt-big">{pct}%</div><div className="mt-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: pct + "%" }} /></div>
      <p className="ap-empty" style={{ marginTop: 8 }}>{label ?? `${value} of ${max}`}</p></div>
  );
}

export function LiveBadge({ updated }: { updated: Date | null }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 15000); return () => clearInterval(t); }, []);
  const secs = updated ? Math.max(0, Math.round((Date.now() - updated.getTime()) / 1000)) : null;
  return <span className="live"><i />Live{secs !== null ? ` · updated ${secs < 10 ? "just now" : secs < 60 ? secs + "s ago" : Math.round(secs / 60) + " min ago"}` : ""}</span>;
}
