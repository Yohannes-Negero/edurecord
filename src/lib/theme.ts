import { useCallback, useState } from "react";
export type Theme = "light" | "dark";
export function applyTheme() {
  let t: Theme = "light"; // light is the default, regardless of the device setting
  try { if (localStorage.getItem("er-theme") === "dark") t = "dark"; } catch { /* ignore */ }
  document.documentElement.setAttribute("data-theme", t);
  return t;
}
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"));
  const toggle = useCallback(() => {
    const n: Theme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", n);
    try { localStorage.setItem("er-theme", n); } catch { /* ignore */ }
    setTheme(n);
  }, []);
  return { theme, toggle };
}
