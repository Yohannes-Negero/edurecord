import { useEffect } from "react";
// Gentle motion for the landing page: scroll reveal and count-up. Skipped for reduced motion.
export function useLandingEffects() {
  useEffect(() => {
    const root = document.documentElement;
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const count = (el: HTMLElement) => {
      const to = parseFloat(el.dataset.count || "0"), dec = +(el.dataset.dec || 0);
      if (rm) { el.textContent = to.toFixed(dec); return; }
      const t0 = performance.now();
      const f = (t: number) => { const p = Math.min((t - t0) / 1400, 1), e = 1 - Math.pow(1 - p, 3); el.textContent = (to * e).toFixed(dec); if (p < 1) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    };
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { const el = e.target as HTMLElement; el.classList.add("in"); if (el.dataset.count) count(el); io.unobserve(el); }
    }), { threshold: 0.12 });
    document.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => io.observe(el));
    if (!rm) {
      document.querySelectorAll<HTMLElement>("[data-rv]").forEach((el) => {
        el.style.setProperty("--dl", (Array.prototype.indexOf.call(el.parentNode!.children, el) % 3) * 0.08 + "s"); io.observe(el);
      });
      root.classList.add("js");
    }
    return () => { io.disconnect(); root.classList.remove("js"); };
  }, []);
}
