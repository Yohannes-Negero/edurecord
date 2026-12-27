import { createClient } from "@supabase/supabase-js";
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const configured = Boolean(url && key);
// Only the public (publishable) key is ever used in the browser. Security is enforced by row level security in the database.
export const supabase = createClient(url ?? "http://localhost", key ?? "missing", { auth: { persistSession: true, autoRefreshToken: true } });
