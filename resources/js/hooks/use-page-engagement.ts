import { useEffect } from "react";
import { trackCustom } from "@/components/site/Tracking";

/**
 * Engagement signals for a content page: how far the visitor scrolled (25/50/75/90 %) and
 * whether they stayed 30 seconds with the tab open. Each fires once per page view.
 */
export function usePageEngagement(name: string, id?: string) {
  useEffect(() => {
    if (!name) return; // caller has nothing to measure yet
    const fired = new Set<number>();
    const base = { content_name: name, ...(id ? { content_id: id } : {}) };
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - window.innerHeight;
      if (max <= 0) return;
      const pct = Math.round((window.scrollY / max) * 100);
      for (const m of [25, 50, 75, 90]) if (pct >= m && !fired.has(m)) { fired.add(m); trackCustom("ScrollDepth", { ...base, percent: m }); }
    };
    let seconds = 0, done = false;
    const iv = window.setInterval(() => {
      if (document.visibilityState !== "visible" || done) return;
      if (++seconds >= 30) { done = true; trackCustom("Engaged30s", base); window.clearInterval(iv); }
    }, 1000);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); window.clearInterval(iv); };
  }, [name, id]);
}
