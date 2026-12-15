import { AlertCircle, CheckCircle2, Clock3, LoaderCircle } from "lucide-react";
import type { EmailRequestState } from "@/lib/auth-email-rules";

export function AuthEmailStatus({ state, requestedAt, recovery = false }: { state: EmailRequestState; requestedAt: Date | null; recovery?: boolean }) {
  if (state === "idle") return null;
  const failed = state === "failed" || state === "unavailable";
  const Icon = state === "sending" ? LoaderCircle : state === "accepted" ? CheckCircle2 : state === "rate_limited" ? Clock3 : AlertCircle;
  const title = state === "sending" ? "Requesting email…" : state === "accepted" ? "Request accepted" : state === "rate_limited" ? "Too many requests" : state === "unavailable" ? "Email service unavailable" : "Email request failed";
  return <div role={failed ? "alert" : "status"} aria-live="polite" className="mt-4 space-y-2 border-l-2 border-primary pl-3 text-sm">
    <p className="flex items-center gap-2 font-medium"><Icon className={`h-4 w-4 shrink-0 ${state === "sending" ? "animate-spin motion-reduce:animate-none" : ""}`} />{title}</p>
    {state === "accepted" && <>
      <p className="text-muted-foreground">{recovery ? "If an account exists for this email, a reset link has been requested." : "A verification link has been requested for your account."}</p>
      <p className="text-muted-foreground">Delivery status: not confirmed. Check your inbox, spam and junk folders. If nothing arrives after a few minutes, resend or contact the Academy.</p>
      {requestedAt && <p className="text-xs text-muted-foreground">Last request: {requestedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>}
    </>}
    {state === "rate_limited" && <p className="text-muted-foreground">Wait at least one minute before trying again. If requests remain blocked, wait longer or contact the Academy.</p>}
    {state === "failed" && <p className="text-muted-foreground">Check your internet connection and try again. If it still fails, contact the Academy for help.</p>}
    {state === "unavailable" && <p className="text-muted-foreground">Email sending is currently unavailable. Contact the Academy to check its email service, then try again.</p>}
  </div>;
}