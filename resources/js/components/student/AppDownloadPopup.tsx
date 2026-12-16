import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { APP_DOWNLOAD_URL } from "@/components/site/AppDownloadBadge";
import { isApp } from "@/lib/app-mode";

const KEY = "hatmee_app_popup_until";
const DAY = 86_400_000;

function remember(days: number) {
  try { localStorage.setItem(KEY, String(Date.now() + days * DAY)); } catch { /* storage blocked */ }
}

/** Invites students to install the Android app. Closed: back in 3 days. Downloaded: back in 60. */
export function AppDownloadPopup() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (isApp || /iPhone|iPad|iPod/i.test(navigator.userAgent)) return;
    try { if (Number(localStorage.getItem(KEY) ?? 0) > Date.now()) return; } catch { /* storage blocked */ }
    const t = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { remember(3); setOpen(false); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  if (!open) return null;
  const close = (days: number) => { remember(days); setOpen(false); };
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/65 p-4 sm:items-center" onClick={() => close(3)}>
      <div role="dialog" aria-modal="true" aria-labelledby="app-popup-title" onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-3xl border border-primary/30 bg-card p-6 text-center shadow-2xl animate-in fade-in slide-in-from-bottom-6 duration-300">
        <button type="button" aria-label="বন্ধ করুন" onClick={() => close(3)} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
        <img src="/icons/app-logo.png" alt="" className="mx-auto h-20 w-20" />
        <h2 id="app-popup-title" className="mt-4 text-xl font-bold">আমাদের App এসে গেছে!</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">এখন mobile থেকে আরও সহজে class দেখুন, live class-এ যোগ দিন আর notice পান। এই account দিয়েই login করতে পারবেন।</p>
        <a href={APP_DOWNLOAD_URL} download onClick={() => close(60)} className="mt-5 flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-cta text-base font-semibold text-primary-foreground"><Download className="h-5 w-5" />App Download করুন</a>
        <p className="mt-2 text-[11px] text-muted-foreground">Android phone-এর জন্য। Install-এর সময় phone অনুমতি চাইলে Allow দিন।</p>
        <button type="button" onClick={() => close(3)} className="mt-2 h-10 w-full text-sm font-medium text-muted-foreground">পরে করব</button>
      </div>
    </div>
  );
}
