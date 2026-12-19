import { Lock } from "lucide-react";

export const CLOSED_DEFAULT = "এই কোর্সের এনরোলমেন্ট আপাতত বন্ধ রয়েছে।";

/** Shown instead of the enrol button while an admin has paused new sign-ups for a course. */
export function EnrollClosed({ note, compact = false }: { note?: string | null; compact?: boolean }) {
  const text = (note || "").trim() || CLOSED_DEFAULT;
  if (compact) return <span className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-muted px-4 text-sm font-semibold text-muted-foreground"><Lock className="h-4 w-4" />ভর্তি বন্ধ</span>;
  return (
    <div role="status" className="rounded-2xl border border-border bg-muted/60 p-4 text-center">
      <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-muted text-muted-foreground"><Lock className="h-5 w-5" /></span>
      <p className="mt-2 font-semibold">ভর্তি আপাতত বন্ধ</p>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
    </div>
  );
}
