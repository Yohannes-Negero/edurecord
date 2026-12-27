import { useSearchParams } from "react-router-dom";
import { supabase } from "./supabase";
import { useList } from "../components/kit";

export type Child = { student_id: string; full_name: string; student_no: number; section: string | null };
/** A parent's linked children, and which one is selected (remembered on this device and in the address). */
export function useChildren() {
  const [sp, setSp] = useSearchParams();
  const list = useList(async () => { const { data, error } = await supabase.rpc("my_children"); if (error) throw error; return (data ?? []) as Child[]; });
  let saved = ""; try { saved = localStorage.getItem("er-child") ?? ""; } catch { /* ignore */ }
  const wanted = sp.get("child") || saved;
  const child = (list.rows as Child[]).find((c) => c.student_id === wanted) ?? (list.rows as Child[])[0];
  const pick = (id: string) => { const n = new URLSearchParams(sp); n.set("child", id); setSp(n, { replace: true }); try { localStorage.setItem("er-child", id); } catch { /* ignore */ } };
  return { children: list.rows as Child[], loading: list.loading, child, pick };
}
