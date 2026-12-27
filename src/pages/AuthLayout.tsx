import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { Logo, Icon } from "../components/ui";
import { useTheme } from "../lib/theme";

export default function AuthLayout({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const { toggle } = useTheme();
  return (
    <div className="ap-auth">
      <aside className="ap-art">
        <Link to="/" aria-label="Back to the homepage"><Logo /></Link>
        <div>
          <h2>Every score, every term, one trusted record.</h2>
          <p>Secure access for directors, teachers and students.</p>
          <ul className="ap-pts"><li><Icon n="ok" />Role-based access to your own data</li><li><Icon n="ok" />Results published only when ready</li><li><Icon n="ok" />Every important change recorded</li></ul>
        </div>
        <small>© 2026 EduRecord</small>
      </aside>
      <main className="ap-form">
        <div className="ap-formtop"><Link to="/" className="ap-back">← Home</Link>
          <button className="sq" onClick={toggle} aria-label="Toggle light or dark mode"><Icon n="moon" /></button></div>
        <div className="t ap-card">
          <h1>{title}</h1>
          {intro && <p className="ap-intro">{intro}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}
