import { Link } from "@tanstack/react-router";
import { BookOpen, PlayCircle } from "lucide-react";
import { progressPercent } from "@/lib/lms-rules";

export type MyCourse = { id: string; active: boolean; total: number; done: number; course: { title: string; slug: string; cover_url: string | null } };

export function CourseCard({ c }: { c: MyCourse }) {
  const pct = progressPercent(Math.min(c.done, c.total), c.total);
  const body = (
    <>
      {c.course.cover_url
        ? <img src={c.course.cover_url} alt="" loading="lazy" className="h-[76px] w-[104px] shrink-0 rounded-xl object-cover" />
        : <span className="grid h-[76px] w-[104px] shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><BookOpen className="h-7 w-7" /></span>}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold leading-snug">{c.course.title}</span>
        {c.active ? (
          <>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} /></span>
            <span className="mt-1 block text-[11px] text-muted-foreground">{c.done}/{c.total} classes · {pct}%</span>
          </>
        ) : <span className="mt-2 block text-[11px] text-destructive">Access is not active</span>}
      </span>
      {c.active && <PlayCircle className="h-7 w-7 shrink-0 text-primary" />}
    </>
  );
  const cls = "flex items-center gap-3 rounded-2xl border border-border bg-card p-2.5";
  return c.active
    ? <Link to="/learn/$slug" params={{ slug: c.course.slug }} search={{ lesson: undefined }} className={`${cls} transition-transform active:scale-[0.98]`}>{body}</Link>
    : <div className={`${cls} opacity-70`}>{body}</div>;
}
