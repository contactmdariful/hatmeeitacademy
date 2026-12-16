import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Play } from "lucide-react";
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
  const active = (courses.data ?? []).filter((c) => c.active);
  const next = active.find((c) => c.total > 0 && c.done < c.total) ?? active[0];
  const name = access.data?.profile.full_name?.split(" ")[0];
  return (
    <AppShell>
      <div className="flex items-center gap-3">
        <img src="/icons/app-logo.png" alt="" className="h-11 w-11" />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">আসসালামু আলাইকুম</p>
          <h1 className="truncate text-lg font-bold">{name || "Hatmee iT Academy"}</h1>
        </div>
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
          <h2 className="mt-7 text-sm font-bold">আমার course</h2>
          {courses.data.length
            ? <div className="mt-3 space-y-3">{courses.data.map((c) => <CourseCard key={c.id} c={c} />)}</div>
            : <p className="mt-3 rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">আপনার account-এ এখনো কোনো course নেই। Course যোগ হলে এখানেই দেখা যাবে।</p>}
        </>
      )}
    </AppShell>
  );
}
