import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Profile, Role } from "./auth";
// Counts for the menu badges. Row level security already limits announcements to the right audience.
export function useBadges(profile: Profile | null, role: Role | null) {
  const [b, setB] = useState({ ann: 0, sup: 0 });
  const seenA = profile?.announcements_seen_at, seenT = profile?.tickets_seen_at, uid = profile?.id;
  const load = useCallback(async () => {
    if (!uid || !role || !seenA || !seenT) return;
    let a = supabase.from("announcements").select("id", { count: "exact", head: true }).gt("created_at", seenA);
    if (role === "director") a = a.neq("author_id", uid);
    const s = role === "director"
      ? supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("status", "open")
      : supabase.from("support_tickets").select("id", { count: "exact", head: true }).eq("user_id", uid).gt("replied_at", seenT);
    const [ra, rs] = await Promise.all([a, s]);
    setB({ ann: ra.count ?? 0, sup: rs.count ?? 0 });
  }, [uid, role, seenA, seenT]);
  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 45000);
    const v = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [load]);
  return b;
}
