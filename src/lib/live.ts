import { useCallback, useEffect, useRef, useState } from "react";
// Loads data, then keeps it fresh: every 30 seconds and whenever the tab becomes visible again.
export function useLive<T>(fn: () => Promise<T>, deps: unknown[] = [], ms = 30000) {
  const [data, setData] = useState<T | null>(null); const [loading, setLoading] = useState(true);
  const [error, setError] = useState(""); const [updated, setUpdated] = useState<Date | null>(null);
  const ref = useRef(fn); ref.current = fn;
  const load = useCallback(async () => {
    try { setData(await ref.current()); setUpdated(new Date()); setError(""); }
    catch { setError("Could not refresh the data."); } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    setLoading(true); void load();
    const t = setInterval(() => void load(), ms);
    const v = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ms, ...deps]);
  return { data, loading, error, updated, reload: load };
}
