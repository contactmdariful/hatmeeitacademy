import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, ClipboardList } from "lucide-react";
import { AppShell, requireAppSession } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { learnq } from "@/lib/learning.functions";

export const Route = createFileRoute("/app/assignments")({
  beforeLoad: requireAppSession,
  component: AppAssignments,
});

function AppAssignments() {
  const { data, isPending, isError, refetch } = useQuery(learnq.assignments());
  const rows = (data ?? []) as { id: string; lesson_id: string; status: string; grade: number | null; feedback: string | null; lesson: { title: string } | null; course: { title: string; slug: string } | null }[];
  return (
    <AppShell>
      <h1 className="text-xl font-bold">Assignment</h1>
      {isPending ? (
        <div className="mt-4 space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>
      ) : isError ? (
        <div className="mt-10 text-center"><p className="text-sm text-muted-foreground">লোড করা যায়নি।</p><Button className="mt-3" onClick={() => void refetch()}>আবার চেষ্টা</Button></div>
      ) : !rows.length ? (
        <div className="mt-20 text-center text-muted-foreground"><ClipboardList className="mx-auto h-12 w-12 opacity-40" /><p className="mt-3 text-sm">এখনো কোনো assignment জমা দেননি।<br />Assignment থাকলে class-এর ভেতরেই পাবেন।</p></div>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((a) => {
            const body = (
              <>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-semibold">{a.lesson?.title || "Assignment"}</h2>
                    {a.course && <p className="mt-0.5 text-xs text-muted-foreground">{a.course.title}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary">{a.status === "graded" ? `${a.grade}/100` : "Review চলছে"}</span>
                  {a.course && <ChevronRight className="mt-1 h-4 w-4 text-muted-foreground" />}
                </div>
                {a.feedback && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-muted p-3 text-xs">{a.feedback}</p>}
              </>
            );
            return a.course
              ? <Link key={a.id} to="/learn/$slug" params={{ slug: a.course.slug }} search={{ lesson: a.lesson_id }} className="block rounded-2xl border border-border bg-card p-4">{body}</Link>
              : <div key={a.id} className="rounded-2xl border border-border bg-card p-4">{body}</div>;
          })}
        </div>
      )}
    </AppShell>
  );
}
