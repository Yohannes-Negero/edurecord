// Edge Function: director-only account management. The service-role key lives only here (Supabase injects it);
// it never reaches the browser. Every call re-checks that the caller is an active director.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const ROLES = ["director", "teacher", "student", "parent"];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE = /^[0-9+() -]{6,20}$/;

function tempPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(14));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // 1. who is calling?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: caller, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !caller.user) return json({ error: "Not signed in" }, 401);
  const callerId = caller.user.id;

  // 2. are they an active director?
  const [r1, r2] = await Promise.all([
    admin.from("user_roles").select("role").eq("user_id", callerId).eq("role", "director").maybeSingle(),
    admin.from("profiles").select("active").eq("id", callerId).maybeSingle(),
  ]);
  if (r1.error || r2.error) {
    console.error(r1.error ?? r2.error);
    return json({ error: `The account service cannot read the database (${(r1.error ?? r2.error)!.message}). Run the service_role permissions SQL from the setup guide.` }, 500);
  }
  if (!r1.data || !r2.data?.active) return json({ error: "Directors only" }, 403);

  const log = (action: string, summary: string, entity_id: string, details: Record<string, unknown>) =>
    admin.from("audit_log").insert({ actor: callerId, action, entity: "accounts", entity_id, summary, details });
  type NewUser = { email?: string; full_name?: string; role?: string; phone?: string; background?: string; section_id?: string; student_ids?: string[]; relationship?: string };
  const createOne = async (u: NewUser): Promise<{ ok: true; id: string; password: string } | { ok: false; error: string }> => {
    const email = String(u.email ?? "").trim().toLowerCase().slice(0, 254), full_name = String(u.full_name ?? "").trim().slice(0, 120), r = String(u.role ?? "").trim();
    const phone = String(u.phone ?? "").trim().slice(0, 20), background = String(u.background ?? "").trim().slice(0, 500), section_id = String(u.section_id ?? "").trim().slice(0, 36);
    if (!EMAIL.test(email)) return { ok: false, error: "Enter a valid email address" };
    if (full_name.length < 2) return { ok: false, error: "Full name is required" };
    if (!ROLES.includes(r)) return { ok: false, error: "Invalid role" };
    if (phone && !PHONE.test(phone)) return { ok: false, error: "Invalid phone number" };
    if (section_id && !UUID.test(section_id)) return { ok: false, error: "Invalid section" };
    const password = tempPassword();
    const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (cErr || !created.user) return { ok: false, error: cErr?.message ?? "Could not create the account" };
    const id = created.user.id;
    const undo = async (msg: string) => { await admin.auth.admin.deleteUser(id); return { ok: false as const, error: msg }; };
    let res = await admin.from("profiles").insert({ id, full_name, phone: phone || null, must_change_password: true });
    if (res.error) return undo(res.error.message);
    res = await admin.from("user_roles").insert({ user_id: id, role: r });
    if (res.error) return undo(res.error.message);
    if (r === "student") {
      res = await admin.from("students").insert({ id });
      if (res.error) return undo(res.error.message);
      if (section_id) {
        const { data: sec } = await admin.from("sections").select("academic_year_id").eq("id", section_id).maybeSingle();
        if (!sec) return undo("Section not found");
        res = await admin.from("enrollments").insert({ student_id: id, section_id, academic_year_id: sec.academic_year_id });
        if (res.error) return undo(res.error.message);
      }
    } else if (r === "teacher") {
      res = await admin.from("teachers").insert({ id, background: background || null });
      if (res.error) return undo(res.error.message);
    } else if (r === "parent") {
      const kids = (Array.isArray(u.student_ids) ? u.student_ids : []).map(String).filter((x) => UUID.test(x)).slice(0, 10);
      const rel = String(u.relationship ?? "Parent").trim().slice(0, 30) || "Parent";
      if (kids.length) {
        res = await admin.from("parent_students").insert(kids.map((student_id) => ({ parent_id: id, student_id, relationship: rel })));
        if (res.error) return undo(res.error.message);
      }
    }
    await log("INSERT", `${full_name} (${r})`, id, { email, role: r, full_name, phone: phone || null });
    return { ok: true, id, password };
  };
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const str = (k: string, max = 200) => (typeof body[k] === "string" ? (body[k] as string).trim().slice(0, max) : "");

  try {
    switch (body.action) {
      case "create_user": {
        const r = await createOne({ email: str("email"), full_name: str("full_name", 120), role: str("role"), phone: str("phone", 20), background: str("background", 500), section_id: str("section_id", 36), student_ids: Array.isArray(body.student_ids) ? (body.student_ids as string[]) : [], relationship: str("relationship", 30) });
        return r.ok ? json({ user_id: r.id, temp_password: r.password }) : json({ error: r.error }, 400); // password is shown to the director once
      }

      case "bulk_create": {
        const role = str("role"); const users = Array.isArray(body.users) ? (body.users as NewUser[]) : [];
        if (role !== "student" && role !== "teacher" && role !== "parent") return json({ error: "Invalid role" }, 400);
        if (users.length === 0 || users.length > 50) return json({ error: "Send between 1 and 50 accounts at a time" }, 400);
        const results = [];
        for (const u of users) {
          const r = await createOne({ ...u, role });
          results.push(r.ok ? { email: String(u.email ?? "").toLowerCase(), ok: true, user_id: r.id, temp_password: r.password } : { email: String(u.email ?? ""), ok: false, error: r.error });
        }
        return json({ results });
      }

      case "reset_password": {
        const id = str("user_id", 36);
        if (!UUID.test(id)) return json({ error: "Invalid user" }, 400);
        const password = tempPassword();
        const { error } = await admin.auth.admin.updateUserById(id, { password });
        if (error) return json({ error: error.message }, 400);
        await admin.from("profiles").update({ must_change_password: true }).eq("id", id);
        const who = await admin.from("profiles").select("full_name").eq("id", id).maybeSingle();
        await log("UPDATE", `Password reset for ${who.data?.full_name ?? "a user"}`, id, { password: { from: "old password", to: "new temporary password" } });
        return json({ temp_password: password });
      }

      case "set_active": {
        const id = str("user_id", 36), active = body.active === true;
        if (!UUID.test(id) || typeof body.active !== "boolean") return json({ error: "Invalid request" }, 400);
        if (!active) {
          if (id === callerId) return json({ error: "You cannot deactivate yourself" }, 400);
          const { data: dirs } = await admin.from("user_roles").select("user_id").eq("role", "director");
          const ids = (dirs ?? []).map((d) => d.user_id as string);
          if (ids.includes(id)) {
            const { data: activeDirs } = await admin.from("profiles").select("id").in("id", ids).eq("active", true).neq("id", id);
            if (!activeDirs?.length) return json({ error: "You cannot deactivate the last director" }, 400);
          }
        }
        const { error } = await admin.from("profiles").update({ active }).eq("id", id);
        if (error) return json({ error: error.message }, 400);
        await admin.auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
        const who = await admin.from("profiles").select("full_name").eq("id", id).maybeSingle();
        await log("UPDATE", `${active ? "Reactivated" : "Deactivated"} ${who.data?.full_name ?? "a user"}`, id, { active: { from: !active, to: active } });
        return json({ ok: true });
      }

      case "update_email": {
        const id = str("user_id", 36), email = str("email").toLowerCase();
        if (!UUID.test(id) || !EMAIL.test(email)) return json({ error: "Invalid request" }, 400);
        const { error } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
        if (error) return json({ error: error.message }, 400);
        const who = await admin.from("profiles").select("full_name").eq("id", id).maybeSingle();
        await log("UPDATE", `Email changed for ${who.data?.full_name ?? "a user"}`, id, { email: { from: "previous email", to: email } });
        return json({ ok: true });
      }

      default:
        return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong" }, 500);
  }
});
