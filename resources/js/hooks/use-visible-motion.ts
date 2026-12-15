import { useEffect, useRef } from "react";

/** Decorative motion consumes frames only while its element is on screen. */
export function useVisibleMotion() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        entry.target.setAttribute("data-motion-visible", String(entry.isIntersecting));
      }
    });
    ref.current.querySelectorAll(".animate-float").forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, []);
  return ref;
}