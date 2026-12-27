import { useState } from "react";
import { Link, NavLink, Outlet, Navigate } from "react-router-dom";
import { useAuth, type Role } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { Icon, Logo, Spinner } from "../components/ui";
import { useAvatar } from "../lib/avatar";
import { useBadges } from "../lib/badges";
import { Modal } from "../components/kit";
import IdleGuard from "../components/IdleGuard";

const NAV: Record<Role, { to?: string; label: string; icon: string }[]> = {
  director: [{ to: "/app/director", label: "Dashboard", icon: "home" }, { to: "/app/director/people", label: "People", icon: "book" }, { to: "/app/director/setup", label: "School setup", icon: "grid" }, { to: "/app/director/timetable", label: "Timetable", icon: "book" }, { to: "/app/director/results", label: "Results", icon: "lock" }, { to: "/app/director/reports", label: "Reports & export", icon: "print" }, { to: "/app/director/announcements", label: "Announcements", icon: "bell" }, { to: "/app/director/support", label: "Support inbox", icon: "send" }, { to: "/app/director/audit", label: "Audit log", icon: "shield" }, { to: "/app/director/backup", label: "Backup", icon: "download" }, { to: "/app/profile", label: "My profile", icon: "book" }],
  teacher: [{ to: "/app/teacher", label: "Dashboard", icon: "home" }, { to: "/app/teacher/classes", label: "My classes", icon: "book" }, { to: "/app/teacher/scores", label: "Enter scores", icon: "grid" }, { to: "/app/timetable", label: "Timetable", icon: "book" }, { to: "/app/announcements", label: "Announcements", icon: "bell" }, { to: "/app/support", label: "Support", icon: "send" }, { to: "/app/profile", label: "My profile", icon: "book" }],
  parent: [{ to: "/app/parent", label: "Dashboard", icon: "home" }, { to: "/app/parent/results", label: "Results", icon: "cup" }, { to: "/app/timetable", label: "Timetable", icon: "book" }, { to: "/app/announcements", label: "Announcements", icon: "bell" }, { to: "/app/support", label: "Support", icon: "send" }, { to: "/app/profile", label: "My profile", icon: "book" }],
  student: [{ to: "/app/student", label: "Dashboard", icon: "home" }, { to: "/app/student/results", label: "My results", icon: "cup" }, { to: "/app/timetable", label: "Timetable", icon: "book" }, { to: "/app/announcements", label: "Announcements", icon: "bell" }, { to: "/app/support", label: "Support", icon: "send" }, { to: "/app/profile", label: "My profile", icon: "book" }],
};

export default function Shell() {
  const { ready, session, profile, role, signOut } = useAuth();
  const { toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const avatar = useAvatar(profile?.avatar_path);
  const badges = useBadges(profile, role);
  const [bell, setBell] = useState(false);
  if (!ready) return <div className="ap-center"><Spinner /></div>;
  if (!session || !profile || !role) return <Navigate to="/login" replace />;
  if (profile.must_change_password) return <Navigate to="/change-password" replace />;
  const isDir = role === "director";
  const annPath = isDir ? "/app/director/announcements" : "/app/announcements", supPath = isDir ? "/app/director/support" : "/app/support";
  const total = badges.ann + badges.sup;
  const count = (to?: string) => (to === annPath ? badges.ann : to === supPath ? badges.sup : 0);
  const initials = profile.full_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className={"ap-shell" + (open ? " open" : "")}>
      <aside className="ap-side" aria-label="Main navigation">
        <div className="ap-sidetop"><Logo /></div>
        <nav className="ap-nav">
          {NAV[role].map((i) => i.to
            ? <NavLink key={i.label} to={i.to} end={i.label === "Dashboard"} className={({ isActive }) => "ap-ni" + (isActive ? " on" : "")} onClick={() => setOpen(false)}><Icon n={i.icon} />{i.label}{count(i.to) > 0 && <span className="ap-badge" aria-label={`${count(i.to)} new`}>{count(i.to) > 9 ? "9+" : count(i.to)}</span>}</NavLink>
            : <span key={i.label} className="ap-ni off" aria-disabled="true"><Icon n={i.icon} />{i.label}<em>Soon</em></span>)}
        </nav>
        <p className="ap-role">Signed in as <b>{role}</b></p>
      </aside>
      {open && <button className="ap-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div className="ap-body">
        <header className="ap-top">
          <button className="sq ap-menu" onClick={() => setOpen(true)} aria-label="Open menu"><Icon n="grid" />{total > 0 && <span className="ap-dot" />}</button>
          <div className="ap-grow" />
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
