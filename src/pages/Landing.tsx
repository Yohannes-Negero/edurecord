import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "../lib/theme";
import { useLandingEffects } from "../lib/landingEffects";
import { Icon, Logo } from "../components/ui";

const rating = (n: number | null) => n === null ? "Not graded" : n >= 90 ? "Excellent" : n >= 80 ? "Very Good" : n >= 70 ? "Good" : n >= 60 ? "Satisfactory" : n >= 50 ? "Pass" : "Fail";

export default function Landing() {
  const { toggle } = useTheme();
  const [score, setScore] = useState("86");
  const v = parseFloat(score); const n = isNaN(v) ? null : Math.max(0, Math.min(100, v));
  useLandingEffects();
  useEffect(() => { document.title = "EduRecord: school records for grades 9 to 12"; }, []);
  const roles = [
    { icon: "home", title: "Directors", text: "Run the whole school from one secure place.", items: ["Manage students, teachers and classes", "Assign teachers to subjects and sections", "Publish and lock results, review the audit log"] },
    { icon: "grid", title: "Teachers", text: "Record assessments and scores quickly and accurately.", items: ["Spreadsheet-style score entry", "Automatic totals, ratings and averages", "Access limited to your own classes"] },
    { icon: "book", title: "Students", text: "See results clearly, only when they are ready.", items: ["Subject-by-subject breakdown", "Average, rating and section rank", "Printable report card"] },
  ];
  const feats = [
    { icon: "grid", title: "Flexible assessments", text: "Quizzes, tests and exams for each class, with maximums that always add up to 100." },
    { icon: "cup", title: "Automatic results", text: "Totals, ratings, averages and section ranks are calculated for you, never typed by hand." },
    { icon: "lock", title: "Publish and lock", text: "Results stay hidden until you publish them, and cannot change once locked." },
    { icon: "bell", title: "Announcements", text: "Reach everyone, or only students or teachers, with a single post." },
    { icon: "send", title: "Support inbox", text: "Questions go to the school office and replies come back inside the portal." },
    { icon: "shield", title: "Complete audit trail", text: "Every important change is recorded with who made it, when, and what changed." },
  ];
  return (
    <>
      <header className="lp-head"><div className="wrap lp-nav">
        <a href="#top" aria-label="EduRecord home"><Logo /></a>
        <nav className="lp-links" aria-label="Main"><a href="#roles">Roles</a><a href="#features">Features</a><a href="#security">Security</a>
          <button className="sq" onClick={toggle} aria-label="Toggle light or dark mode"><Icon n="moon" /></button>
          <Link to="/login" className="btn btn-c">Sign in</Link></nav></div></header>
      <main id="top">
        <section className="lp-hero"><div className="wrap lp-grid">
          <div className="rise">
            <span className="lp-pill"><b />Built for grades 9 to 12</span>
            <h1>Every score, every term, <span className="lp-grad">one trusted record.</span></h1>
            <p className="lp-lead">EduRecord gives directors, teachers and students one secure place for marks, results and announcements, with report cards ready the moment results are published.</p>
            <div className="lp-cta"><Link to="/login" className="btn btn-c">Sign in to your account <Icon n="go" /></Link><a href="#features" className="btn btn-w">Explore features</a></div>
            <ul className="lp-trust"><li><Icon n="ok" />Role-based access</li><li><Icon n="ok" />Full audit trail</li><li><Icon n="ok" />Printable report cards</li></ul>
            <p className="lp-note">Accounts are created by your school. There is no public sign-up.</p>
          </div>
          <div className="lp-visual rise d2">
            <div className="t lp-float lp-f1"><span className="circ"><Icon n="bell" /></span><span><b>Results published</b><small>Grade 11 · just now</small></span></div>
            <div className="t lp-float lp-f2"><span className="circ"><Icon n="ok" /></span><span><b>Scores saved</b><small>Physics · 42 students</small></span></div>
            <div className="lp-win">
              <div className="lp-wbar"><i /><i /><i /><span>edurecord.app · My results</span></div>
              <div className="lp-wbody">
                <aside className="lp-wside"><span><Icon n="home" />Dashboard</span><span className="on"><Icon n="cup" />My results</span><span><Icon n="bell" />Announcements</span><span><Icon n="send" />Support</span></aside>
                <div className="lp-wmain">
                  <div className="lp-wrow"><div><small className="mut">Grade 11 · Natural Science</small><h3 style={{ fontSize: 20 }}>Term 1 results</h3></div><span className="kt-badge b-ok">Published</span></div>
                  <div className="lp-wgrid">
                    <div className="lp-ringbox"><svg viewBox="0 0 120 120" role="img" aria-label="Term average 85.8 out of 100"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2457D6" /><stop offset="1" stopColor="#0891B2" /></linearGradient></defs>
                      <circle cx="60" cy="60" r="52" fill="none" stroke="var(--surface)" strokeWidth="11" /><circle className="ring-v" cx="60" cy="60" r="52" fill="none" stroke="url(#rg)" strokeWidth="11" strokeLinecap="round" strokeDasharray="327" strokeDashoffset="46" transform="rotate(-90 60 60)" />
                      <text x="60" y="69" textAnchor="middle" data-count="85.8" data-dec="1">85.8</text></svg><small className="mut">Term average</small></div>
                    <div>
                      <div className="lp-bar"><div><span>Mathematics</span><b>88</b></div><div className="tr"><i style={{ "--w": "88%" } as React.CSSProperties} /></div></div>
                      <div className="lp-bar"><div><span>English</span><b>92</b></div><div className="tr"><i style={{ "--w": "92%" } as React.CSSProperties} /></div></div>
                      <div className="lp-bar"><div><span>Physics</span><b>79</b></div><div className="tr"><i style={{ "--w": "79%" } as React.CSSProperties} /></div></div>
                      <div className="lp-bar"><div><span>Chemistry</span><b>84</b></div><div className="tr"><i style={{ "--w": "84%" } as React.CSSProperties} /></div></div>
                    </div></div>
                  <div className="lp-chips"><span className="lp-chip"><Icon n="cup" />Section rank 3 of 42</span><span className="lp-chip"><Icon n="ok" />Very Good</span></div>
                  <small className="mut" style={{ display: "block", marginTop: 12 }}>Sample data for illustration only</small>
                </div></div></div>
          </div></div></section>

        <section id="roles" className="lp-sec"><div className="wrap">
          <span className="lp-eye" data-rv>One system, three roles</span><h2 data-rv>Everyone sees exactly what they need.</h2>
          <p className="lp-sub" data-rv>A focused workspace for each person, and nothing they should not see.</p>
          <div className="lp-3">{roles.map((r) => (
            <article key={r.title} className="t lp-card" data-rv><span className="lp-ic"><Icon n={r.icon} /></span><h3>{r.title}</h3><p>{r.text}</p>
              <ul>{r.items.map((i) => <li key={i}><Icon n="ok" />{i}</li>)}</ul></article>))}</div></div></section>

        <section id="features" className="lp-sec lp-alt"><div className="wrap">
          <span className="lp-eye" data-rv>Features</span><h2 data-rv>Less paperwork. More time for teaching.</h2>
          <div className="lp-3">{feats.map((f) => (
            <article key={f.title} className="t lp-card" data-rv><span className="lp-ic"><Icon n={f.icon} /></span><h3>{f.title}</h3><p>{f.text}</p></article>))}</div>
          <div className="t lp-demo" data-rv><div><h3>See how ratings work</h3><p>Every total is scaled to 100 and rated automatically: 90+ Excellent, 80+ Very Good, 70+ Good, 60+ Satisfactory, 50+ Pass, below 50 Fail. Try a mark.</p></div>
            <div><label htmlFor="score" className="mut" style={{ display: "block", marginBottom: 8, fontWeight: 600 }}>Enter a mark out of 100</label>
              <div className="lp-try"><input id="score" type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} inputMode="numeric" /><span className="lp-rate" aria-live="polite">{rating(n)}</span></div>
              <div className="lp-meter" aria-hidden="true"><i style={{ width: (n ?? 0) + "%" }} /></div></div></div>
        </div></section>

        <section className="lp-sec"><div className="wrap">
          <span className="lp-eye" data-rv>How it works</span><h2 data-rv>From first mark to report card in three steps.</h2>
          <div className="lp-steps">
            <div className="lp-step" data-rv><div className="n">1</div><h3>Set up the term</h3><p>The director adds sections, subjects, students and teaching assignments.</p></div>
            <div className="lp-step" data-rv><div className="n">2</div><h3>Teachers enter scores</h3><p>Marks save as they type and totals appear straight away.</p></div>
            <div className="lp-step" data-rv><div className="n">3</div><h3>Publish results</h3><p>Students see their report card and rank the moment results go live.</p></div></div></div></section>

        <section id="security" className="lp-sec" style={{ paddingTop: 0 }}><div className="wrap">
          <div className="lp-dark" data-rv><div><span className="lp-eye">Security</span><h2>Private by design.</h2>
            <p>Permissions are enforced on the server, not just on screen. Students see only their own published results, and teachers reach only their own classes.</p></div>
            <div className="lp-checks"><div><Icon n="shield" />Role-based access</div><div><Icon n="ok" />Audit log</div><div><Icon n="lock" />Locked results</div><div><Icon n="ok" />No public sign-up</div></div></div></div></section>

        <section id="signin" className="lp-sec" style={{ paddingTop: 0 }}><div className="wrap">
          <div className="lp-final" data-rv><h2>Ready to open your records?</h2><p>Sign in with the email your school gave you. New here? Ask your school director for an invitation.</p>
            <Link to="/login" className="btn btn-c" style={{ minHeight: 50, padding: "0 28px", fontSize: 16 }}>Sign in <Icon n="go" /></Link></div></div></section>
      </main>
      <footer className="lp-foot"><div className="wrap"><span>© 2026 EduRecord. A school records system for grades 9 to 12.</span><span>Need access? Contact your school director.</span></div></footer>
    </>
  );
}
