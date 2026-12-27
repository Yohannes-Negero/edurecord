import { useEffect, useRef } from "react";
import { supabase } from "./supabase";
import { useAuth } from "./auth";
// Remembers the previous "last seen" time (to highlight what is new) and marks everything as seen when the page opens.
export function useSeen(field: "announcements_seen_at" | "tickets_seen_at") {
  const { profile, refresh } = useAuth();
  const prev = useRef(new Date(profile![field]).getTime());
  useEffect(() => {
    void supabase.from("profiles").update({ [field]: new Date().toISOString() }).eq("id", profile!.id).then(() => refresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return prev.current;
}
