import { useState } from "react";
import { impersonateStop } from "@/lib/security.functions";

/** Shown while a super admin is viewing the site as a student. The server session is the source of truth; this only offers the way back. */
export function ImpersonationBanner() {
  const who = typeof window !== "undefined" ? (window as unknown as { __IMP__?: string }).__IMP__ : undefined;
  const [busy, setBusy] = useState(false);
  if (!who) return null;
  const stop = async () => { setBusy(true); try { await impersonateStop(); } finally { window.location.href = "/admin/students"; } };
  return <div className="fixed inset-x-0 bottom-0 z-[100] flex items-center justify-center gap-3 bg-amber-500 px-3 py-2 text-sm font-medium text-black">
    <span>Viewing as {who} — everything you do is recorded.</span>
    <button type="button" disabled={busy} onClick={stop} className="rounded bg-black px-3 py-1 text-xs font-semibold text-white">Return to admin</button>
  </div>;
}
