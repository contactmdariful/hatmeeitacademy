import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ArrowLeft, Bell } from "lucide-react";
import { AppShell, requireAppSession } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { markMessagesSeen, studentFeedQuery } from "@/lib/student.functions";

export const Route = createFileRoute("/app/notices")({
  beforeLoad: requireAppSession,
  component: AppNotices,
});

function AppNotices() {
  const qc = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery(studentFeedQuery());
  const unread = data?.unread ?? 0;
  useEffect(() => {
    if (unread > 0) void markMessagesSeen().then(() => qc.invalidateQueries({ queryKey: ["me", "student-feed"] })).catch(() => undefined);
  }, [unread, qc]);
  const rows = (data?.announcements ?? []) as { id: string; title: string; body: string; created_at: string; course: { title: string } | null }[];
  return (
    <AppShell>
      <div className="flex items-center gap-2">
        <Link to="/app" replace aria-label="Back" className="-ml-2 grid h-10 w-10 place-items-center rounded-full"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="text-xl font-bold">Notice</h1>
      </div>
      {isPending ? (
        <div className="mt-4 space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>
      ) : isError ? (
        <div className="mt-10 text-center"><p className="text-sm text-muted-foreground">লোড করা যায়নি।</p><Button className="mt-3" onClick={() => void refetch()}>আবার চেষ্টা</Button></div>
      ) : !rows.length ? (
        <div className="mt-20 text-center text-muted-foreground"><Bell className="mx-auto h-12 w-12 opacity-40" /><p className="mt-3 text-sm">নতুন কোনো notice নেই।</p></div>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((a) => (
            <article key={a.id} className="rounded-2xl border border-border bg-card p-4">
              <p className="text-[11px] text-muted-foreground">{new Date(a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}{a.course ? ` · ${a.course.title}` : ""}</p>
              <h2 className="mt-1 text-sm font-semibold">{a.title}</h2>
              <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{a.body}</p>
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
