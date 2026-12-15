import { useEffect, useRef, useState } from "react";

export const CONFIRMATION_INTERVAL_MS = 3000;
export const CONFIRMATION_MAX_CHECKS = 10;
export const CONFIRMATION_WINDOW_MS = 60000;

/** Sequential checks only; hidden/offline pages and unmounted orders do no work. */
export function usePaymentConfirmation(order: string | undefined, pending: boolean, busy: boolean, check: () => void) {
  const latest = useRef(check);
  latest.current = check;
  const [run, setRun] = useState({ order, count: 0, started: Date.now() });
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setRun({ order, count: 0, started: Date.now() });
    setExpired(false);
  }, [order]);
  const exhausted = expired || run.count >= CONFIRMATION_MAX_CHECKS;
  useEffect(() => {
    if (!order || !pending || run.order !== order || exhausted) return;
    const remaining = CONFIRMATION_WINDOW_MS - (Date.now() - run.started);
    const deadline = window.setTimeout(() => setExpired(true), Math.max(0, remaining));
    const timer = busy ? undefined : window.setTimeout(() => {
      if (Date.now() - run.started >= CONFIRMATION_WINDOW_MS) return;
      if (document.visibilityState !== "visible" || !navigator.onLine) {
        setRun((prev) => ({ ...prev }));
        return;
      }
      setRun((prev) => ({ ...prev, count: prev.count + 1 }));
      latest.current();
    }, CONFIRMATION_INTERVAL_MS);
    return () => { window.clearTimeout(deadline); window.clearTimeout(timer); };
  }, [order, pending, busy, exhausted, run]);
  return { exhausted };
}