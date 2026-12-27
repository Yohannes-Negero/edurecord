// Edge Function: sends email notifications through Resend. Called by the director's screens after publishing results,
// posting an announcement or replying to a support ticket. Recipients are always worked out here from the database
// (never taken from the browser), and every event is claimed once so nobody receives the same email twice.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").slice(0, 150);
const chunk = <T,>(a: T[], n: number) => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Mail = { to: string; subject: string; html: string; text: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  // who is calling? only active directors may trigger notifications
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: caller, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !caller.user) return json({ error: "Not signed in" }, 401);
  const callerId = caller.user.id;
  const [r1, r2] = await Promise.all([
    admin.from("user_roles").select("role").eq("user_id", callerId).eq("role", "director").maybeSingle(),
    admin.from("profiles").select("active").eq("id", callerId).maybeSingle()]);
  if (r1.error || r2.error) return json({ error: "The service cannot read the database" }, 500);
  if (!r1.data || !r2.data?.active) return json({ error: "Directors only" }, 403);

  const key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("MAIL_FROM");
  if (!key || !from) return json({ configured: false, sent: 0, total: 0 });       // email not set up yet: the app keeps working
  const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, ""), api = Deno.env.get("RESEND_API_URL") ?? "https://api.resend.com";
  const school = Deno.env.get("SCHOOL_NAME") ?? "EduRecord";

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }

  // ---- helpers ----
  const pageAll = async (make: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>) => {
    const out: any[] = [];
    for (let f = 0; ; f += 1000) { const { data, error } = await make(f, f + 999); if (error) throw error; out.push(...(data ?? [])); if ((data ?? []).length < 1000) break; }
    return out;
  };
  const people = async (ids: string[]) => {                      // active people who have not switched emails off, with their address
    const out: { id: string; name: string; email: string }[] = [];
    for (const part of chunk([...new Set(ids)], 150)) {
      const { data } = await admin.from("profiles").select("id,full_name").in("id", part).eq("active", true).eq("email_notifications", true);
      const rows = data ?? []; if (!rows.length) continue;
      const { data: em } = await admin.rpc("service_emails", { p_ids: rows.map((r) => r.id) });
      const m = new Map((em ?? []).map((e: any) => [e.id, e.email as string]));
      for (const r of rows) { const e = m.get(r.id); if (e) out.push({ id: r.id, name: r.full_name, email: e }); }
    }
    return out;
  };
  const claim = async (kind: string, refs: string[]) => {          // returns only the refs that were not emailed before
    if (!refs.length) return [] as string[];
    const { data, error } = await admin.from("notifications_sent").upsert(refs.map((ref) => ({ kind, ref })), { onConflict: "kind,ref", ignoreDuplicates: true }).select("ref");
    if (error) throw error; return (data ?? []).map((d: any) => d.ref as string);
  };
  const unclaim = (kind: string, refs: string[]) => admin.from("notifications_sent").delete().eq("kind", kind).in("ref", refs);
  const layout = (heading: string, inner: string, path: string, button: string) => {
    const link = site ? `${site}${path}` : "";
    return `<div style="font-family:Arial,Helvetica,sans-serif;background:#F5F7FB;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E3E8F1;border-radius:12px;padding:28px">
<div style="font-weight:700;color:#2457D6;font-size:15px;margin-bottom:14px">${esc(school)}</div><h2 style="margin:0 0 14px;font-size:20px;color:#0F1B2D">${esc(heading)}</h2>
<div style="color:#33405A;font-size:15px;line-height:1.6">${inner}</div>${link ? `<p style="margin:24px 0 0"><a href="${esc(link)}" style="background:#2457D6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;display:inline-block">${esc(button)}</a></p>` : ""}
<p style="margin:26px 0 0;font-size:12px;color:#7A8499">You can switch these emails off in your profile settings.</p></div></div>`;
  };
  const send = async (mails: Mail[]) => {
    let sent = 0, stopped = "", error = "";
    for (const part of chunk(mails, 100)) {
      const res = await fetch(`${api}/emails/batch`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(part.map((m) => ({ from, to: [m.to], subject: m.subject, html: m.html, text: m.text }))) });
      if (res.ok) { sent += part.length; await sleep(600); continue; }
      const j = await res.json().catch(() => ({} as any));
      const name = String(j?.name ?? ""), msg = String(j?.message ?? "");
      if (res.status === 429 || name.includes("quota")) { stopped = "the daily email limit was reached"; break; }
      error = /verify a domain|not verified|testing emails/i.test(msg) ? "your sending domain is not verified in Resend yet" : "the email service refused the message"; break;
    }
    return { sent, stopped, error };
  };

  try {
    let kind = "", refs: string[] = [], mails: Mail[] = [], what = "";

    if (body.kind === "announcement") {
      const id = String(body.id ?? ""); if (!UUID.test(id)) return json({ error: "Invalid request" }, 400);
      const { data: a } = await admin.from("announcements").select("id,title,body,audience,author_id").eq("id", id).maybeSingle();
      if (!a) return json({ error: "Announcement not found" }, 404);
      kind = "announcement"; refs = await claim(kind, [a.id]); if (!refs.length) return json({ configured: true, sent: 0, total: 0 });
      const roles = a.audience === "students" ? ["student"] : a.audience === "teachers" ? ["teacher"] : a.audience === "parents" ? ["parent"] : ["student", "teacher", "director", "parent"];
      const rows = await pageAll((f, t) => admin.from("user_roles").select("user_id").in("role", roles).order("user_id").range(f, t));
      const to = await people(rows.map((r) => r.user_id).filter((u) => u !== a.author_id));
      what = `announcement “${oneLine(a.title)}”`;
      mails = to.map((p) => ({ to: p.email, subject: `New announcement: ${oneLine(a.title)}`,
        html: layout(a.title, `<p style="white-space:pre-wrap;margin:0">${esc(a.body)}</p>`, "/app/announcements", "Open the portal"),
        text: `${a.title}\n\n${a.body}\n\n${site ? site + "/app/announcements" : ""}` }));
    } else if (body.kind === "ticket_reply") {
      const id = String(body.id ?? ""); if (!UUID.test(id)) return json({ error: "Invalid request" }, 400);
      const { data: t } = await admin.from("support_tickets").select("id,user_id,subject,reply,replied_at").eq("id", id).maybeSingle();
      if (!t || !t.reply) return json({ error: "No reply to send" }, 404);
      kind = "ticket_reply"; refs = await claim(kind, [`${t.id}:${t.replied_at}`]); if (!refs.length) return json({ configured: true, sent: 0, total: 0 });
      const to = await people([t.user_id]); what = "support reply";
      mails = to.map((p) => ({ to: p.email, subject: `Reply to your message: ${oneLine(t.subject)}`,
        html: layout("The school office replied", `<p style="margin:0 0 10px"><b>${esc(t.subject)}</b></p><p style="white-space:pre-wrap;margin:0">${esc(t.reply)}</p>`, "/app/support", "Open the portal"),
        text: `The school office replied to "${t.subject}":\n\n${t.reply}\n\n${site ? site + "/app/support" : ""}` }));
    } else if (body.kind === "results") {
      const ids = (Array.isArray(body.assignment_ids) ? body.assignment_ids : []).map(String).filter((x) => UUID.test(x)).slice(0, 100);
      if (!ids.length) return json({ error: "Invalid request" }, 400);
      const { data: as } = await admin.from("teaching_assignments").select("id,section_id,subjects(name),terms(name),result_publications(published_at)").in("id", ids);
      const pub = (as ?? []).map((x: any) => ({ ...x, at: (Array.isArray(x.result_publications) ? x.result_publications[0] : x.result_publications)?.published_at })).filter((x) => x.at);
      kind = "results"; const claimed = new Set(await claim(kind, pub.map((x) => `${x.id}:${x.at}`))); refs = [...claimed];
      const fresh = pub.filter((x) => claimed.has(`${x.id}:${x.at}`)); if (!fresh.length) return json({ configured: true, sent: 0, total: 0 });
      const enr = await pageAll((f, t) => admin.from("enrollments").select("student_id,section_id").in("section_id", [...new Set(fresh.map((x) => x.section_id))]).order("student_id").range(f, t));
      const subjectsOf = new Map<string, string[]>(); const term = fresh[0].terms?.name ?? "";
      for (const e of enr) for (const x of fresh.filter((f) => f.section_id === e.section_id)) subjectsOf.set(e.student_id, [...(subjectsOf.get(e.student_id) ?? []), x.subjects?.name ?? "a subject"]);
      const to = await people([...subjectsOf.keys()]); what = "published results";
      // parents hear about their children's results too (one email per parent, covering all their children)
      const kidIds = [...subjectsOf.keys()], links: { parent_id: string; student_id: string }[] = [];
      for (const part of chunk(kidIds, 150)) { const { data } = await admin.from("parent_students").select("parent_id,student_id").in("student_id", part); links.push(...(data ?? [])); }
      const names = new Map<string, string>();
      for (const part of chunk(kidIds, 150)) { const { data } = await admin.from("profiles").select("id,full_name").in("id", part); (data ?? []).forEach((x: any) => names.set(x.id, x.full_name)); }
      const kidsOf = new Map<string, string[]>(); for (const l of links) kidsOf.set(l.parent_id, [...(kidsOf.get(l.parent_id) ?? []), l.student_id]);
      const parents = await people([...kidsOf.keys()]);
      mails = to.map((p) => { const list = [...new Set(subjectsOf.get(p.id) ?? [])];
        return { to: p.email, subject: `Your results are published${term ? ` (${oneLine(term)})` : ""}`,
          html: layout("Your results are ready", `<p style="margin:0 0 10px">Hello ${esc(p.name.split(" ")[0])}, results have been published for:</p><ul style="margin:0;padding-left:20px">${list.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`, "/app/student/results", "View my results"),
          text: `Hello ${p.name.split(" ")[0]}, results have been published for: ${list.join(", ")}.\n${site ? site + "/app/student/results" : ""}` }; });
      mails.push(...parents.map((p) => { const kids = kidsOf.get(p.id) ?? [];
        const body = kids.map((k) => `<li><b>${esc(names.get(k) ?? "Your child")}</b>: ${esc([...new Set(subjectsOf.get(k) ?? [])].join(", "))}</li>`).join("");
        return { to: p.email, subject: `Results published${term ? ` (${oneLine(term)})` : ""}`,
          html: layout("Results are ready", `<p style="margin:0 0 10px">Hello ${esc(p.name.split(" ")[0])}, results have been published for your ${kids.length === 1 ? "child" : "children"}:</p><ul style="margin:0;padding-left:20px">${body}</ul>`, "/app/parent/results", "View results"),
          text: `Results have been published: ${kids.map((k) => `${names.get(k) ?? "your child"} (${[...new Set(subjectsOf.get(k) ?? [])].join(", ")})`).join("; ")}.\n${site ? site + "/app/parent/results" : ""}` }; }));
    } else return json({ error: "Unknown notification" }, 400);

    if (mails.length === 0) return json({ configured: true, sent: 0, total: 0 });
    const r = await send(mails);
    if (r.sent === 0) await unclaim(kind, refs);                                   // nothing went out, so allow a retry
    else await admin.from("notifications_sent").update({ recipients: r.sent }).eq("kind", kind).in("ref", refs);
    await admin.from("audit_log").insert({ actor: callerId, action: "EXPORT", entity: "export", summary: `Emailed ${r.sent} of ${mails.length} people: ${what}`, details: null });
    return json({ configured: true, sent: r.sent, total: mails.length, stopped: r.stopped || undefined, error: r.error || undefined });
  } catch (e) {
    console.error(e); return json({ error: "Something went wrong" }, 500);
  }
});
