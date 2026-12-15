import { useEffect, useRef, useState } from "react";
import { classifyEmailError, resendSeconds, type EmailRequestState } from "@/lib/auth-email-rules";

export function useAuthEmail() {
  const [state, setState] = useState<EmailRequestState>("idle");
  const [requestedAt, setRequestedAt] = useState<Date | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const [now, setNow] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    if (!retryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);
  const seconds = resendSeconds(retryAt, now);
  const request = async (send: () => Promise<{ error: unknown }>) => {
    if (pending.current || resendSeconds(retryAt, Date.now()) > 0) return;
    pending.current = true;
    setState("sending");
    try {
      const { error } = await send();
      if (error) throw error;
      const time = Date.now();
      setRequestedAt(new Date(time));
      setState("accepted");
      setNow(time);
      setRetryAt(time + 60_000);
    } catch (error) {
      const result = classifyEmailError(error);
      setState(result);
      if (result === "rate_limited") { const time = Date.now(); setNow(time); setRetryAt(time + 60_000); }
    } finally { pending.current = false; }
  };
  const reset = () => { setState("idle"); setRequestedAt(null); };
  return { state, requestedAt, seconds, request, reset, busy: state === "sending" };
}