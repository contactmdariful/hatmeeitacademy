import { useEffect, useState } from "react";

/** Coalesce scroll events and render only when crossing the threshold. */
export function useScrollThreshold(threshold: number) {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    let frame = 0;
    let previous = window.scrollY > threshold;
    setPassed(previous);
    const measure = () => {
      frame = 0;
      const next = window.scrollY > threshold;
      if (next !== previous) { previous = next; setPassed(next); }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    window.addEventListener("scroll", schedule, { passive: true });
    return () => { window.removeEventListener("scroll", schedule); cancelAnimationFrame(frame); };
  }, [threshold]);
  return passed;
}