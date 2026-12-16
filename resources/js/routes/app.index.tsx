import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell, ChevronRight, Play, Video } from "lucide-react";
import { studentFeedQuery } from "@/lib/student.functions";
import { learnq } from "@/lib/learning.functions";
import { classState } from "@/lib/student-rules";
import { AppShell, requireAppSession } from "@/components/app/AppShell";
import { CourseCard } from "@/components/app/CourseCard";
import { Button } from "@/components/ui/button";
import { lq } from "@/lib/lms.functions";
import { myAccessQuery } from "@/lib/access.functions";
import { useSignOut } from "@/hooks/use-sign-out";

export const Route = createFileRoute("/app/")({
  beforeLoad: requireAppSession,
  head: () => ({ meta: [{ title: "Hatmee iT Academy" }, { name: "robots", content: "noindex" }] }),
  component: AppHome,
});

function AppHome() {
  const access = useQuery(myAccessQuery());
  const courses = useQuery(lq.myCourses());
  const signOut = useSignOut();
  const feed = useQuery(studentFeedQuery());
  const certs = useQuery(learnq.certificates());
  const unread = feed.data?.unread ?? 0;
  const live = (feed.data?.live ?? []).find((c) => classState(c.starts_at, c.duration_minutes, Date.now()) !== "ended");
  const active = (courses.data ?? []).filter((c) => c.active);
  const next = active.find((c) => c.total > 0 && c.done < c.total) ?? active[0];
  const name = access.data?.profile.full_name?.split(" ")[0];
  return (
    <AppShell>
      <div className="flex items-center gap-3">
        <img src="/icons/app-logo.png" alt="" className="h-11 w-11" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">আসসালামু আলাইকুম</p>
          <h1 className="truncate text-lg font-bold">{name || "Hatmee iT Academy"}</h1>
        </div>
        <Link to="/app/notices" aria-label="Notice" className="relative grid h-11 w-11 place-items-center rounded-full border border-border bg-card">
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">{unread > 9 ? "9+" : unread}</span>}
        </Link>
      </div>
      {courses.isPending ? (
        <div className="mt-6 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>
      ) : courses.isError ? (
        <div className="mt-16 text-center">
          <p className="text-sm text-muted-foreground">Course লোড করা যায়নি। Internet দেখে আবার চেষ্টা করুন।</p>
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={() => void courses.refetch()}>আবার চেষ্টা</Button>
            <Button variant="outline" onClick={signOut}>Logout</Button>
          </div>
        </div>
      ) : (
        <>
          {next && (
            <Link to="/learn/$slug" params={{ slug: next.course.slug }} search={{ lesson: undefined }} className="mt-6 block overflow-hidden rounded-3xl bg-gradient-to-br from-[#f59e0b] to-[#ea6a0a] p-5 text-[#1a0f04] shadow-lg transition-transform active:scale-[0.98]">
              <p className="text-xs font-semibold opacity-75">{next.done > 0 ? "যেখানে ছেড়েছিলেন" : "শুরু করুন"}</p>
              <p className="mt-1 line-clamp-2 text-lg font-bold leading-snug">{next.course.title}</p>
              <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#111] px-4 py-2 text-sm font-semibold text-white"><Play className="h-4 w-4 fill-current" />{next.done > 0 ? "চালিয়ে যান" : "Class শুরু"}</span>
            </Link>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {([["Course", active.length], ["Class শেষ", active.reduce((n, c) => n + Math.min(c.done, c.total), 0)], ["Certificate", (certs.data ?? []).filter((c: { revoked: boolean }) => !c.revoked).length]] as const).map(([label, n]) => (
              <div key={label} className="rounded-2xl border border-border bg-card px-2 py-3 text-center">
                <p className="text-xl font-bold text-primary">{n}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          {live && (
            <Link to="/app/live" className="mt-3 flex items-center gap-3 rounded-2xl border border-primary/40 bg-primary-soft p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Video className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] font-semibold text-primary">পরের live class</span>
                <span className="block truncate text-sm font-semibold">{live.title}</span>
                <span className="block text-[11px] text-muted-foreground">{new Date(live.starts_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" })}</span>
              </span>
              <ChevronRight className="h-5 w-5 text-muted-foreground" />
            </Link>
          )}
          <h2 className="mt-7 text-sm font-bold">আমার course</h2>
          {courses.data.length
            ? <div className="mt-3 space-y-3">{courses.data.map((c) => <CourseCard key={c.id} c={c} />)}</div>
            : <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">আপনার account-এ এখনো কোনো course নেই। Course যোগ হলে এখানেই দেখা যাবে।</p>}
        </>
      )}
    </AppShell>
  );
}
