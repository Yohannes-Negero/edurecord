import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export type Role = "director" | "teacher" | "student" | "parent";
export type Profile = { id: string; full_name: string; phone: string | null; avatar_path: string | null; active: boolean; must_change_password: boolean; announcements_seen_at: string; tickets_seen_at: string; email_notifications: boolean };
type Ctx = {
  ready: boolean; session: Session | null; profile: Profile | null; role: Role | null; recovery: boolean; notice: string;
  refresh: () => Promise<void>; signOut: (reason?: string) => Promise<void>; clearNotice: () => void;
};
const AuthCtx = createContext<Ctx | null>(null);
export const useAuth = () => { const c = useContext(AuthCtx); if (!c) throw new Error("AuthProvider missing"); return c; };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (uid: string) => {
    const [p, r] = await Promise.all([
      supabase.from("profiles").select("id,full_name,phone,avatar_path,active,must_change_password,announcements_seen_at,tickets_seen_at,email_notifications").eq("id", uid).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", uid).maybeSingle(),
    ]);
    if (p.error || r.error) {
      setNotice(`Signed in, but your profile could not be read (${(p.error ?? r.error)!.message}). Ask whoever set up the database to check the table permissions.`);
      await supabase.auth.signOut(); setProfile(null); setRole(null); return;
    }
    if (!p.data || !r.data || !p.data.active) {
      setNotice("Your account is not active. Please contact your school director.");
      await supabase.auth.signOut(); setProfile(null); setRole(null); return;
    }
    setProfile(p.data as Profile); setRole(r.data.role as Role);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session) await load(data.session.user.id);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT") { setProfile(null); setRole(null); setRecovery(false); }
      else if (s && (event === "SIGNED_IN" || event === "USER_UPDATED")) setTimeout(() => { void load(s.user.id); }, 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const value: Ctx = {
    ready, session, profile, role, recovery, notice,
    refresh: async () => { if (session) await load(session.user.id); },
    signOut: async (reason?: string) => { if (reason) setNotice(reason); await supabase.auth.signOut(); },
    clearNotice: () => setNotice(""),
  };
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
