import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PlayCircle, Video } from "lucide-react";
import { AppShell, requireAppSession } from "@/components/app/AppShell";
import { JoinLiveButton } from "@/components/learn/JoinLiveButton";
import { Button } from "@/components/ui/button";
import { openExternal } from "@/lib/app-mode";
import { studentFeedQuery } from "@/lib/student.functions";
import { classState } from "@/lib/student-rules";

export const Route = createFileRoute("/app/live")({
  beforeLoad: requireAppSession,
  component: AppLive,
});

function AppLive() {
  const { data, isPending, isError, refetch } = useQuery(studentFeedQuery());
  const now = Date.now();
  const rows = (data?.live ?? []).map((c) => ({ ...c, state: classState(c.starts_at, c.duration_minutes, now) }));
  const sorted = [...rows.filter((c) => c.state !== "ended"), ...rows.filter((c) => c.state === "ended").reverse()];
  return (
    <AppShell>
      <h1 className="text-xl font-bold">Live class</h1>
      {isPending ? (
        <div className="mt-4 space-y-3">{[0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted" />)}</div>
      ) : isError ? (
        <div className="mt-10 text-center"><p className="text-sm text-muted-foreground">লোড করা যায়নি।</p><Button className="mt-3" onClick={() => void refetch()}>আবার চেষ্টা</Button></div>
      ) : !sorted.length ? (
        <div className="mt-20 text-center text-muted-foreground"><Video className="mx-auto h-12 w-12 opacity-40" /><p className="mt-3 text-sm">এখন কোনো live class নেই।</p></div>
      ) : (
        <div className="mt-4 space-y-3">
          {sorted.map((c) => (
            <article key={c.id} className={`rounded-2xl border border-border bg-card p-4 ${c.state === "ended" ? "opacity-75" : ""}`}>
              <p className="text-[11px] font-semibold text-primary">{new Date(c.starts_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" })} · {c.duration_minutes} মিনিট</p>
              <h2 className="mt-1 text-sm font-semibold">{c.title}</h2>
              {c.course?.title && <p className="mt-0.5 text-xs text-muted-foreground">{c.course.title}</p>}
              {c.state !== "ended"
                ? <JoinLiveButton sessionId={c.id} size="default" label="Class-এ যোগ দিন" className="mt-3 h-11 w-full rounded-xl" />
                : c.recording_url
                  ? <Button variant="outline" className="mt-3 h-11 w-full rounded-xl bg-none" onClick={() => openExternal(c.recording_url!)}><PlayCircle className="mr-2 h-4 w-4" />Recording দেখুন</Button>
                  : <p className="mt-2 text-xs text-muted-foreground">Class শেষ হয়েছে</p>}
            </article>
          ))}
        </div>
      )}
    </AppShell>
  );
}
