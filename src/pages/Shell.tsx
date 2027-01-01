import { useState } from "react";
import { Link, NavLink, Outlet, Navigate, useLocation } from "react-router-dom";
import { useAuth, type Role } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { Icon, Logo, Spinner } from "../components/ui";
import { useAvatar } from "../lib/avatar";
import { useBadges } from "../lib/badges";
import { Avatar, Modal, must, useList } from "../components/kit";
import { supabase } from "../lib/supabase";
import IdleGuard from "../components/IdleGuard";

const NAV: Record<Role, { to?: string; label: string; icon: string }[]> = {
  director: [{ to: "/app/director", label: "Dashboard", icon: "home" }, { to: "/app/director/people", label: "People", icon: "book" }, { to: "/app/director/setup", label: "School setup", icon: "grid" }, { to: "/app/director/timetable", label: "Timetable", icon: "book" }, { to: "/app/director/results", label: "Results", icon: "lock" }, { to: "/app/director/reports", label: "Reports & export", icon: "print" }, { to: "/app/director/announcements", label: "Announcements", icon: "bell" }, { to: "/app/director/support", label: "Support inbox", icon: "send" }, { to: "/app/director/audit", label: "Audit log", icon: "shield" }, { to: "/app/director/backup", label: "Backup", icon: "download" }, { to: "/app/profile", label: "My profile", icon: "book" }],
  teacher: [{ to: "/app/teacher", label: "Dashboard", icon: "home" }, { to: "/app/teacher/classes", label: "My classes", icon: "book" }, { to: "/app/teacher/scores", label: "Enter scores", icon: "grid" }, { to: "/app/timetable", label: "Timetable", icon: "book" }, { to: "/app/announcements", label: "Announcements", icon: "bell" }, { to: "/app/support", label: "Support", icon: "send" }, { to: "/app/profile", label: "My profile", icon: "book" }],
  parent: [{ to: "/app/parent", label: "Dashboard", icon: "home" }, { to: "/app/parent/results", label: "Results", icon: "cup" }, { to: "/app/timetable", label: "Timetable", icon: "book" }, { to: "/app/announcements", label: "Announcements", icon: "bell" }, { to: "/app/support", label: "Support", icon: "send" }, { to: "/app/profile", label: "My profile", icon: "book" }],
  student: [{ to: "/app/student", label: "Dashboard", icon: "home" }, { to: "/app/student/results", label: "My results", icon: "cup" }, { to: "/app/timetable", label: "Timetable", icon: "book" }, { to: "/app/announcements", label: "Announcements", icon: "bell" }, { to: "/app/support", label: "Support", icon: "send" }, { to: "/app/profile", label: "My profile", icon: "book" }],
};

const GROUPS: Record<Role, Record<string, string>> = {
  director: { Dashboard: "Overview", People: "School", "School setup": "School", Timetable: "School", Results: "Academics", "Reports & export": "Academics", Announcements: "Communication", "Support inbox": "Communication", "Audit log": "System", Backup: "System", "My profile": "Account" },
  teacher: { Dashboard: "Overview", "My classes": "Teaching", "Enter scores": "Teaching", Timetable: "Teaching", Announcements: "Communication", Support: "Communication", "My profile": "Account" },
  student: { Dashboard: "Overview", "My results": "Learning", Timetable: "Learning", Announcements: "Communication", Support: "Communication", "My profile": "Account" },
  parent: { Dashboard: "Overview", Results: "My child", Timetable: "My child", Announcements: "Communication", Support: "Communication", "My profile": "Account" },
};
const CRUMB: Record<string, string> = { people: "People", import: "Import", setup: "School setup", results: "Results", reports: "Reports & export", announcements: "Announcements", support: "Support", audit: "Audit log", backup: "Backup", timetable: "Timetable", classes: "My classes", scores: "Enter scores", class: "Class", profile: "My profile" };
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

function Crumbs({ role }: { role: Role }) {
  const { pathname } = useLocation();
  let segs = pathname.replace(/^\/app\/?/, "").split("/").filter(Boolean); const inRole = segs[0] === role; if (inRole) segs = segs.slice(1);
  const items: { label: string; to: string }[] = []; let acc = "/app" + (inRole ? "/" + role : "");
  for (const sg of segs) { acc += "/" + sg; if (CRUMB[sg]) items.push({ label: CRUMB[sg], to: acc }); }
  if (!items.length) items.push({ label: "Dashboard", to: `/app/${role}` });
  return (
    <nav className="crumbs" aria-label="Breadcrumb"><Link to={`/app/${role}`}>{cap(role)}</Link>
      {items.map((c, i) => <span key={c.to}><i aria-hidden="true">›</i>{i === items.length - 1 ? <b aria-current="page">{c.label}</b> : <Link to={c.to}>{c.label}</Link>}</span>)}</nav>
  );
}

export default function Shell() {
  const { ready, session, profile, role, signOut } = useAuth();
  const { toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const avatar = useAvatar(profile?.avatar_path);
  const badges = useBadges(profile, role);
  const [bell, setBell] = useState(false);
  const [mini, setMini] = useState(() => { try { return localStorage.getItem("er-mini") === "1"; } catch { return false; } });
  const termQ = useList(() => must(supabase.from("terms").select("name,academic_years(name)").eq("is_active", true).limit(1)));
  const term: any = termQ.rows[0];
  const flip = () => { const n = !mini; setMini(n); try { localStorage.setItem("er-mini", n ? "1" : "0"); } catch { /* ignore */ } };
  if (!ready) return <div className="ap-center"><Spinner /></div>;
  if (!session || !profile || !role) return <Navigate to="/login" replace />;
  if (profile.must_change_password) return <Navigate to="/change-password" replace />;
  const isDir = role === "director";
  const annPath = isDir ? "/app/director/announcements" : "/app/announcements", supPath = isDir ? "/app/director/support" : "/app/support";
  const total = badges.ann + badges.sup;
  const count = (to?: string) => (to === annPath ? badges.ann : to === supPath ? badges.sup : 0);
  const initials = profile.full_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className={"ap-shell" + (open ? " open" : "") + (mini ? " mini" : "")}>
      <aside className="ap-side" aria-label="Main navigation">
        <div className="ap-sidetop"><Logo /></div>
        <nav className="ap-nav">
          {NAV[role].map((i, idx) => { const g = GROUPS[role][i.label], prev = idx > 0 ? GROUPS[role][NAV[role][idx - 1].label] : "";
            return (<div key={i.label} className="ap-ng">{g !== prev && <p className="ap-grp">{g}</p>}
              <NavLink to={i.to!} title={i.label} end={i.label === "Dashboard"} className={({ isActive }) => "ap-ni" + (isActive ? " on" : "")} onClick={() => setOpen(false)}>
                <Icon n={i.icon} /><span className="ap-lbl">{i.label}</span>{count(i.to) > 0 && <span className="ap-badge" aria-label={`${count(i.to)} new`}>{count(i.to) > 9 ? "9+" : count(i.to)}</span>}</NavLink></div>); })}
        </nav>
        <div className="ap-sidefoot">
          <div className="ap-ucard"><Avatar name={profile.full_name} size={38} /><span className="ap-uinfo"><b>{profile.full_name}</b><small>{cap(role)}</small></span></div>
          <button className="ap-collapse" onClick={flip} aria-label={mini ? "Expand the menu" : "Collapse the menu"} title={mini ? "Expand" : "Collapse"}><i>{mini ? "»" : "«"}</i><span className="ap-lbl">Collapse</span></button>
        </div>
      </aside>
      {open && <button className="ap-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div className="ap-body">
        <header className="ap-top">
          <button className="sq ap-menu" onClick={() => setOpen(true)} aria-label="Open menu"><Icon n="grid" />{total > 0 && <span className="ap-dot" />}</button>
          <Crumbs role={role} />
          <div className="ap-grow" />
          {term && <span className="termchip" title="Active academic term">{term.academic_years?.name} · {term.name}</span>}
          <button className="sq" onClick={() => setBell(true)} aria-label={total ? `Notifications, ${total} new` : "Notifications"}><Icon n="bell" />{total > 0 && <span className="ap-dot ap-num">{total > 9 ? "9+" : total}</span>}</button>
          <button className="sq" onClick={toggle} aria-label="Toggle light or dark mode"><Icon n="moon" /></button>
          <div className="ap-user"><span className="ap-av" aria-hidden="true">{avatar ? <img src={avatar} alt="" /> : initials}</span><span className="ap-uname">{profile.full_name}</span>
            <button className="btn btn-w ap-so" onClick={() => void signOut()}>Sign out</button></div>
        </header>
        <div className="ap-main"><Outlet /></div>
      </div>
      <IdleGuard />
      {bell && <Modal title="Notifications" small onClose={() => setBell(false)}>
        {total === 0 ? <p>You are all caught up.</p> : <div className="ap-notes">
          {badges.ann > 0 && <Link to={annPath} onClick={() => setBell(false)} className="t ap-note"><b>{badges.ann}</b> new announcement{badges.ann === 1 ? "" : "s"}</Link>}
          {badges.sup > 0 && <Link to={supPath} onClick={() => setBell(false)} className="t ap-note"><b>{badges.sup}</b> {isDir ? `open support ticket${badges.sup === 1 ? "" : "s"}` : `new repl${badges.sup === 1 ? "y" : "ies"} to your messages`}</Link>}
        </div>}
      </Modal>}
    </div>
  );
}
