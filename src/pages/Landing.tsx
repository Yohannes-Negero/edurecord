import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useTheme } from "../lib/theme";
import { useLandingEffects } from "../lib/landingEffects";
import { Icon, Logo } from "../components/ui";
import { BarList, Columns, Donut, Line, RATING_COLORS } from "../components/charts";

const acc = (c: string) => ({ "--acc": c }) as CSSProperties;
const PORTALS = [
  { name: "Directors", color: "#2457D6", icon: "home", title: "Run the whole school from one dashboard", text: "See what needs attention, manage people and classes, publish results and keep everything in order.",
    points: ["Live dashboard with attention alerts", "People, classes, subjects and enrolment", "Timetable planner that prevents clashes", "Publish, lock and print report cards", "Audit log and one-click backup"] },
  { name: "Teachers", color: "#0891B2", icon: "grid", title: "Enter scores in minutes, not hours", text: "A spreadsheet-style grid that saves as you type and works out totals and ratings for you.",
    points: ["Keyboard-friendly score entry", "Blank means not graded, never zero", "Class averages and rating charts", "Your timetable and today’s classes", "Export or print any class"] },
  { name: "Students", color: "#0E8F6E", icon: "book", title: "Results, rank and progress at a glance", text: "Students see only their own published results, with charts and a printable report card.",
    points: ["Subject-by-subject breakdown", "Compare with the class average", "Progress across terms", "Weekly timetable", "Announcements and support"] },
  { name: "Parents", color: "#B7791F", icon: "bell", title: "Stay close to your child’s progress", text: "Parents follow results, the timetable and school news for each of their children, and nothing more.",
    points: ["Switch between children", "Results and report cards", "Timetable and today’s classes", "Email when results are published", "A direct line to the school office"] },
];
const FEATURES: [string, string, string, string][] = [
  ["grid", "Spreadsheet score entry", "Type scores straight into a grid with automatic saving, validation and keyboard shortcuts.", "#2457D6"],
  ["cup", "Automatic results", "Totals, ratings, averages and section ranks are calculated for you, never typed by hand.", "#0E8F6E"],
  ["lock", "Publish and lock", "Results stay hidden until you publish them, and can’t change once locked.", "#C0341D"],
  ["print", "Report cards", "Beautiful printable report cards for a student or a whole section, ready to save as PDF.", "#0891B2"],
  ["book", "Timetables", "A weekly planner that refuses double-booked teachers or classes. Everyone sees their own.", "#B7791F"],
  ["home", "Parent portal", "Parents follow their children’s results and timetable from their own account.", "#2457D6"],
  ["bell", "Announcements and email", "Reach everyone, or just one group, in the portal and by email.", "#0891B2"],
  ["send", "Support inbox", "Questions go to the school office, and replies come back inside the portal.", "#0E8F6E"],
  ["shield", "Complete audit trail", "Every important change is recorded with who made it, when, and what changed.", "#475569"],
  ["upload", "Bulk import", "Create hundreds of accounts from a spreadsheet, with every row checked first.", "#B7791F"],
  ["download", "Exports and backup", "Download results as CSV and a full backup of your school’s data in one click.", "#2457D6"],
  ["star", "Live dashboards", "Charts and alerts refresh by themselves, so you always see the current picture.", "#C0341D"],
];
const FAQ: [string, string][] = [
  ["Who creates the accounts?", "The school director creates accounts, one by one or from a spreadsheet. There is no public sign-up, so strangers can’t register."],
  ["Can a parent see other students?", "No. A parent only sees the children linked to their account, and students only ever see their own results."],
  ["Can we get our data out?", "Yes. Directors can download class results as CSV, print report cards for a whole section, and download a full backup at any time."],
  ["What if someone forgets their password?", "They use “Forgot password” to receive an email link, or the director can issue a new temporary password."],
  ["Does it work on phones?", "Yes. Every page adapts to phones and tablets, and there is a dark mode for night-time use."],
  ["Can results be changed after publishing?", "Directors can lock results so nothing can be edited, and every important change is written to the audit log."],
];

function MockDirector() {
  return (<div className="lp2-mock">
    <div className="lp2-kpis">{[["Students", "842", "book", "#2457D6"], ["Teachers", "46", "home", "#0891B2"], ["Published", "7 / 12", "cup", "#0E8F6E"]].map(([l, n, ic, c]) =>
      <div key={l} className="t stat" style={acc(c)}><span className="stat-i"><Icon n={ic} /></span><div><div className="ap-n">{n}</div><div className="ap-empty">{l}</div></div></div>)}</div>
    <div className="lp2-two"><div className="t"><h4>Students per grade</h4><Columns height={120} data={[{ label: "Grade 9", value: 230 }, { label: "Grade 10", value: 218 }, { label: "Grade 11", value: 204 }, { label: "Grade 12", value: 190 }]} /></div>
      <div className="t"><h4>Needs attention</h4><div className="att-col"><span className="att"><b>2</b>open support tickets</span><span className="att"><b>3</b>students not enrolled</span><span className="att"><b>5</b>classes unpublished</span></div></div></div></div>);
}
function MockTeacher() {
  const rows: [string, number, number, number][] = [["Abel T.", 9, 26, 51], ["Meron K.", 8, 24, 47], ["Samuel D.", 10, 28, 55], ["Hana B.", 7, 22, 44]];
  return (<div className="lp2-mock"><div className="t" style={{ padding: 0, overflow: "hidden" }}><table className="lp2-mini"><thead><tr><th>Student</th><th>Quiz /10</th><th>Mid /30</th><th>Final /60</th><th>Total</th></tr></thead>
    <tbody>{rows.map(([n, a, b, c]) => <tr key={n}><td><b>{n}</b></td><td>{a}</td><td>{b}</td><td>{c}</td><td><span className="kt-badge b-ok">{a + b + c}</span></td></tr>)}</tbody></table></div>
    <div className="t"><h4>Grading progress</h4><BarList suffix="%" rows={[{ label: "Mathematics 11A", value: 100, color: "#0E8F6E" }, { label: "Physics 11A", value: 65 }, { label: "Mathematics 11B", value: 35 }]} /></div></div>);
}
function MockStudent() {
  return (<div className="lp2-mock"><div className="t"><h4>My scores <span className="sub">line = class average</span></h4><BarList rows={[{ label: "English", value: 92, color: "#0E8F6E", marker: 78 }, { label: "Mathematics", value: 88, color: "#0E8F6E", marker: 74 }, { label: "Chemistry", value: 84, color: "#0E8F6E", marker: 71 }, { label: "Physics", value: 79, color: "#2457D6", marker: 70 }]} /></div>
    <div className="lp2-two"><div className="t"><h4>Progress</h4><Line points={[{ label: "T1", value: 78.4 }, { label: "T2", value: 82.1 }, { label: "T3", value: 85.8 }]} /></div>
      <div className="t lp2-rank"><span className="kt-badge b-ok">Very Good</span><div className="ap-n">3 / 42</div><div className="ap-empty">Section rank</div></div></div></div>);
}
function MockParent() {
  const cells = [["Maths", "Room 12"], ["English", "Room 12"], ["", ""], ["Physics", "Lab 1"], ["", ""], ["Chemistry", "Lab 2"], ["Maths", "Room 12"], ["", ""], ["Biology", "Room 9"]];
  return (<div className="lp2-mock"><div className="t lp2-child"><span className="av" style={{ width: 40, height: 40, background: "var(--tint)", color: "var(--tint-ink)" }}>AT</span><div><b>Abel Tesfaye</b><div className="ap-empty">Grade 11 Natural · A</div></div><span className="kt-badge b-ok" style={{ marginLeft: "auto" }}>Average 85.8</span></div>
    <div className="t"><h4>This week</h4><div className="lp2-ttg">{["Mon", "Tue", "Wed"].map((d) => <b key={d}>{d}</b>)}{cells.map(([s, r], i) => <div key={i} className={s ? "lp2-slot" : "lp2-slot empty"}>{s && <><b>{s}</b><span>{r}</span></>}</div>)}</div></div>
    <div className="t"><h4>Latest news</h4><ul className="ap-log"><li><b>Exam week starts Monday</b><time>Today</time></li></ul></div></div>);
}

export default function Landing() {
  const { toggle } = useTheme(); const [tab, setTab] = useState(0);
  useLandingEffects();
  useEffect(() => { document.title = "EduRecord: student management system for grades 9 to 12"; }, []);
  const P = PORTALS[tab]; const Mock = [MockDirector, MockTeacher, MockStudent, MockParent][tab];
  return (
    <>
      <div className="lp2-bar">New: parent accounts and timetables are here.<a href="#portals">See the four portals →</a></div>
      <header className="lp-head"><div className="wrap lp-nav">
        <a href="#top" aria-label="EduRecord home"><Logo /></a>
        <nav className="lp-links" aria-label="Main"><a href="#portals">Portals</a><a href="#features">Features</a><a href="#how">How it works</a><a href="#security">Security</a><a href="#faq">FAQ</a>
          <button className="sq" onClick={toggle} aria-label="Toggle light or dark mode"><Icon n="moon" /></button><Link to="/login" className="btn btn-c">Sign in</Link></nav></div></header>

      <main id="top">
        <section className="lp2-hero"><div className="lp2-shape s1" aria-hidden="true" /><div className="lp2-shape s2" aria-hidden="true" />
          <div className="wrap lp2-grid">
            <div className="rise">
              <span className="lp-pill"><b />Student management for grades 9 to 12</span>
              <h1>Every score, every term, <span className="lp-grad">one trusted record.</span></h1>
              <p className="lp-lead">EduRecord brings marks, results, timetables, announcements and parent access into one secure system, so directors, teachers, students and parents always see the same truth.</p>
              <div className="lp-cta"><Link to="/login" className="btn btn-c">Sign in to your portal <Icon n="go" /></Link><a href="#portals" className="btn btn-w">Take the tour</a></div>
              <ul className="lp-trust"><li><Icon n="ok" />Role-based privacy</li><li><Icon n="ok" />Live dashboards</li><li><Icon n="ok" />Report cards in one click</li></ul>
            </div>
            <div className="lp2-show rise d2">
              <div className="t lp-float lp-f1"><span className="circ"><Icon n="ok" /></span><span><b>Results published</b><small>Grade 11 · just now</small></span></div>
              <div className="t lp-float lp-f2"><span className="circ" style={{ background: "#FFF3D6", color: "#7A4F00" }}><Icon n="book" /></span><span><b>Today · Mathematics</b><small>08:00 · Room 12</small></span></div>
              <div className="t lp-float lp2-f3"><span className="circ"><Icon n="cup" /></span><span><b>Section rank 3 of 42</b><small>Calculated automatically</small></span></div>
              <div className="lp-win"><div className="lp-wbar"><i /><i /><i /><span>edurecord.app · Director dashboard</span></div>
                <div className="lp-wbody"><aside className="lp-wside"><span className="on"><Icon n="home" />Dashboard</span><span><Icon n="book" />People</span><span><Icon n="grid" />Timetable</span><span><Icon n="lock" />Results</span><span><Icon n="shield" />Audit log</span></aside>
                  <div className="lp2-wmain"><div className="bn" style={{ marginBottom: 14 }}><div className="bn-in" style={{ padding: "16px 20px" }}><div><div className="bn-date">Tuesday</div><h1 style={{ fontSize: 22 }}>Welcome back</h1></div><span className="live"><i />Live</span></div></div>
                    <div className="lp2-two"><div className="t"><h4>Students per grade</h4><Columns height={100} data={[{ label: "G9", value: 230 }, { label: "G10", value: 218 }, { label: "G11", value: 204 }, { label: "G12", value: 190 }]} /></div>
                      <div className="t"><h4>Ratings</h4><Donut center="842" sub="students" parts={Object.entries({ Excellent: 14, "Very Good": 38, Good: 52, Pass: 14 }).map(([label, value]) => ({ label, value, color: RATING_COLORS[label] }))} /></div></div>
                    <small className="mut" style={{ display: "block", marginTop: 10 }}>Sample data for illustration</small></div></div></div>
            </div></div></section>

        <section className="lp2-stats"><div className="wrap lp2-statgrid">{[["4", "portals", "Directors, teachers, students and parents"], ["Live", "dashboards", "Charts refresh by themselves"], ["1 click", "report cards", "For a student or a whole section"], ["Private", "by design", "Rules enforced on the server"]].map(([a, b, c]) =>
          <div key={b} data-rv><div className="lp2-sn">{a} <span>{b}</span></div><p>{c}</p></div>)}</div></section>

        <section id="portals" className="lp-sec"><div className="wrap">
          <span className="lp-eye" data-rv>One platform, four portals</span><h2 data-rv>A tailored workspace for everyone in your school.</h2>
          <div className="lp2-tabs" role="tablist" data-rv>{PORTALS.map((p, i) => <button key={p.name} role="tab" aria-selected={tab === i} className="lp2-tab" style={acc(p.color)} onClick={() => setTab(i)}><Icon n={p.icon} />{p.name}</button>)}</div>
          <div className="lp2-pane" key={tab} style={acc(P.color)}>
            <div><h3>{P.title}</h3><p>{P.text}</p><ul>{P.points.map((x) => <li key={x}><Icon n="ok" />{x}</li>)}</ul><Link to="/login" className="btn btn-c">Sign in as {P.name.slice(0, -1).toLowerCase()} <Icon n="go" /></Link></div>
            <div className="lp2-stage"><Mock /></div></div></div></section>

        <section id="features" className="lp-sec lp-alt"><div className="wrap">
          <span className="lp-eye" data-rv>Features</span><h2 data-rv>Everything a school needs, nothing it doesn’t.</h2><p className="lp-sub" data-rv>From the first mark to the printed report card, every step is built in.</p>
          <div className="lp2-feat">{FEATURES.map(([ic, t, d, c]) => <article key={t} className="t lp-card" data-rv style={acc(c)}><span className="lp-ic" style={{ background: "color-mix(in srgb,var(--acc) 14%,transparent)", color: "var(--acc)" }}><Icon n={ic} /></span><h3>{t}</h3><p>{d}</p></article>)}</div></div></section>

        <section className="lp-sec"><div className="wrap lp2-split">
          <div data-rv><span className="lp-eye">Report cards</span><h2>Report cards families can trust.</h2><p className="lp-sub">Totals, ratings and rank are calculated by the system, never typed by hand, and shown only once results are published.</p>
            <ul className="lp2-ticks"><li><Icon n="ok" />Subject-by-subject breakdown with every assessment</li><li><Icon n="ok" />Average, rating and section rank</li><li><Icon n="ok" />Print or save as PDF for one student or a whole class</li><li><Icon n="ok" />Locked results can never be changed</li></ul></div>
          <div className="t lp2-rcard" data-rv><div className="kt-row"><Logo /><span className="kt-badge b-ok">Published</span></div><h3 style={{ margin: "14px 0 2px" }}>Report card · Term 1</h3><p className="ap-empty">Abel Tesfaye · Grade 11 Natural · A</p>
            <table className="lp2-mini" style={{ margin: "12px 0" }}><tbody>{[["Mathematics", 88, "Very Good"], ["English", 92, "Excellent"], ["Physics", 79, "Good"], ["Chemistry", 84, "Very Good"]].map(([s, n, r]) => <tr key={String(s)}><td><b>{s}</b></td><td>{n}</td><td><span className="kt-badge b-ok">{r}</span></td></tr>)}</tbody></table>
            <div className="rc-sum"><div><b>85.8</b>Average</div><div><b>Very Good</b>Rating</div><div><b>3 of 42</b>Rank</div></div></div></div></section>

        <section id="how" className="lp-sec lp-alt"><div className="wrap">
          <span className="lp-eye" data-rv>How it works</span><h2 data-rv>From first mark to the family’s inbox in four steps.</h2>
          <div className="lp2-steps">{[["Set up the term", "Add classes, subjects, students and teachers, or import them from a spreadsheet."], ["Plan the week", "Build the timetable. The system stops teacher and class clashes."], ["Teach and grade", "Teachers enter scores in the grid. Totals and charts update live."], ["Publish to families", "Publish results. Students and parents see them and get an email."]].map(([t, d], i) =>
            <div key={t} className="lp-step" data-rv><div className="n">{i + 1}</div><h3>{t}</h3><p>{d}</p></div>)}</div></div></section>

        <section id="security" className="lp-sec"><div className="wrap"><div className="lp-dark" data-rv><div><span className="lp-eye">Security and privacy</span><h2>Private by design.</h2>
          <p>Permissions are enforced on the server, not just on screen. Students see only their own published results, parents only their own children, and teachers only their own classes.</p></div>
          <div className="lp-checks"><div><Icon n="shield" />Role-based access</div><div><Icon n="ok" />Complete audit log</div><div><Icon n="lock" />Locked results</div><div><Icon n="ok" />No public sign-up</div><div><Icon n="lock" />Private photo storage</div><div><Icon n="ok" />Auto sign-out when idle</div></div></div></div></section>

        <section id="faq" className="lp-sec lp-alt"><div className="wrap lp2-faqw">
          <div><span className="lp-eye" data-rv>FAQ</span><h2 data-rv>Questions, answered.</h2><p className="lp-sub" data-rv>Can’t find what you need? Ask your school office.</p></div>
          <div className="lp2-faq">{FAQ.map(([q, a]) => <details key={q} data-rv><summary>{q}</summary><p>{a}</p></details>)}</div></div></section>

        <section className="lp-sec" style={{ paddingTop: 0 }}><div className="wrap"><div className="lp2-cta" data-rv><div className="lp2-shape s3" aria-hidden="true" />
          <h2>Ready to open your records?</h2><p>Sign in with the email your school gave you. New here? Ask your school director for an invitation.</p>
          <Link to="/login" className="btn btn-c" style={{ minHeight: 52, padding: "0 30px", fontSize: 16 }}>Sign in <Icon n="go" /></Link></div></div></section>
      </main>

      <footer className="lp2-foot"><div className="wrap lp2-footgrid">
        <div><Logo /><p>A secure student management system for grades 9 to 12: marks, results, timetables and parent access in one place.</p></div>
        <div><h4>Product</h4><a href="#features">Features</a><a href="#portals">Portals</a><a href="#how">How it works</a><a href="#security">Security</a></div>
        <div><h4>Portals</h4><Link to="/login">Directors</Link><Link to="/login">Teachers</Link><Link to="/login">Students</Link><Link to="/login">Parents</Link></div>
        <div><h4>Account</h4><Link to="/login">Sign in</Link><Link to="/forgot">Forgot password</Link><a href="#faq">FAQ</a></div></div>
        <div className="wrap lp2-foot2"><span>© 2026 EduRecord. All rights reserved.</span><span>Need access? Contact your school director.</span></div></footer>
    </>
  );
}
