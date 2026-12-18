import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, Lock, PlayCircle } from "lucide-react";
import { ExamsPanel } from "@/components/learn/ExamsPanel";
import { CourseFeed } from "@/components/learn/Activities";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Props = { data: any; current: any; slug: string; pct: number; watch: Record<string, { pct?: number }> | undefined };

/**
 * The course sidebar. On large screens it is its own scroll area: scrolling the lessons never moves the
 * video page. The progress header stays on top, modules fold open/closed, and the lesson being watched
 * is highlighted and kept in view.
 */
export function LessonSidebar({ data, current, slug, pct, watch }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const flat: any[] = data.outline.flatMap((s: any) => s.lessons);
  const doneCount = flat.filter((l) => data.completed.includes(l.id)).length;
  const sectionOf = (id?: string) => data.outline.findIndex((s: any) => s.lessons.some((l: any) => l.id === id));
  const [shut, setShut] = useState<Set<number>>(new Set());

  // A module that holds the playing lesson is always open; others keep the student's own choice.
  const here = sectionOf(current?.id);
  useEffect(() => { setShut((p) => { if (!p.has(here)) return p; const n = new Set(p); n.delete(here); return n; }); }, [here]);

  // Keep the playing lesson visible inside the sidebar (never scrolls the page itself).
  useEffect(() => {
    const box = scroller.current;
    if (!box || !current?.id || !window.matchMedia("(min-width: 1024px)").matches) return;
    const el = box.querySelector<HTMLElement>(`[data-lesson="${current.id}"]`);
    if (!el) return;
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.top < b.top + 8 || r.bottom > b.bottom - 8) box.scrollTo({ top: box.scrollTop + (r.top - b.top) - b.height / 3, behavior: "smooth" });
  }, [current?.id, shut]);

  const toggle = (i: number) => setShut((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n; });

  return (
    <aside className="flex flex-col border-t border-border bg-card lg:h-screen lg:w-[22rem] lg:shrink-0 lg:border-l lg:border-t-0">
      <div className="shrink-0 border-b border-border bg-gradient-to-b from-primary/10 to-transparent p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Course content</p>
            <p className="mt-1 text-sm font-semibold">{doneCount} of {flat.length} lessons done</p>
          </div>
          <span className="text-2xl font-bold leading-none text-primary tabular-nums">{pct}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Your progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overscroll-contain lg:overflow-y-auto">
        <CourseFeed courseId={data.course.id} />
        {data.canLearn && <ExamsPanel courseId={data.course.id} />}
        <nav className="space-y-2 p-3" aria-label="Lessons">
          {data.outline.map((s: any, i: number) => {
            const open = !shut.has(i);
            const sd = s.lessons.filter((l: any) => data.completed.includes(l.id)).length;
            return (
              <section key={s.id ?? "none"} className="overflow-hidden rounded-xl border border-border bg-background/40">
                <button type="button" onClick={() => toggle(i)} aria-expanded={open} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/60">
                  <span className="flex-1 text-[13px] font-semibold leading-snug">{s.title}</span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${sd === s.lessons.length && sd > 0 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{sd}/{s.lessons.length}</span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
                {open && (
                  <ul className="border-t border-border/70">
                    {s.lessons.map((l: any) => {
                      const on = current?.id === l.id, done = data.completed.includes(l.id), p = watch?.[l.id]?.pct ?? 0, lock = (!data.canLearn && !l.is_preview) || l.locked;
                      return (
                        <li key={l.id}>
                          <Link data-lesson={l.id} to="/learn/$slug" params={{ slug }} search={{ lesson: l.id }} aria-current={on ? "true" : undefined}
                            className={`relative flex items-start gap-2.5 px-3 py-2.5 text-sm transition-colors ${on ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted/60"}`}>
                            {on && <span className="absolute inset-y-1 left-0 w-1 rounded-r-full bg-primary" />}
                            <span className="mt-0.5 shrink-0">
                              {done ? <CheckCircle2 className="h-4 w-4 text-primary" /> : on ? <PlayCircle className="h-4 w-4" /> : <span className="block h-4 w-4 rounded-full border border-muted-foreground/50" />}
                            </span>
                            <span className="min-w-0 flex-1 leading-snug">
                              {l.title}
                              {!done && p > 0 && <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary/70" style={{ width: `${p}%` }} /></span>}
                            </span>
                            {lock && <Lock className="mt-1 h-3 w-3 shrink-0 text-muted-foreground" />}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
