import { ExamsPanel } from "@/components/learn/ExamsPanel";
import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Circle, Download, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Markdown } from "@/components/site/Markdown";
import { lq, setLessonComplete } from "@/lib/lms.functions";
import { progressPercent, toEmbed } from "@/lib/lms-rules";
import { CourseDiscussion } from "@/components/learn/Discussion";
import { LessonVideo } from "@/components/learn/LessonVideo";
import { HatmeePlayer } from "@/components/learn/HatmeePlayer";
import { LessonNotes } from "@/components/learn/LessonNotes";
import { sq } from "@/lib/study.functions";
import { AssignmentPanel, CertificateBanner, CourseFeed, QuizPanel } from "@/components/learn/Activities";
import { seoHead } from "@/lib/seo";
import { isApp } from "@/lib/app-mode";

export const Route = createFileRoute("/_authenticated/learn/$slug")({
  validateSearch: (s: SearchRaw) => ({ lesson: sp.uuid(s.lesson) }),
  loader: async ({ context, params }) => {
    const p = await context.queryClient.ensureQueryData(lq.player(params.slug));
    if (!p) throw notFound();
  },
  head: () => seoHead({ title: "Course player", description: "Watch lessons and track your progress at Hatmee IT Academy.", path: "/learn", noindex: true }),
  notFoundComponent: () => <div className="p-10 text-center">Course not found. <Link to="/dashboard" className="text-primary underline">Back to dashboard</Link></div>,
  component: Player,
});

function Player() {
  const { slug } = Route.useParams();
  const { lesson: lessonId } = Route.useSearch();
  const { data } = useSuspenseQuery(lq.player(slug));
  const qc = useQueryClient();
  const toggle = useServerFn(setLessonComplete);
  const m = useMutation({
    mutationFn: (v: { lessonId: string; done: boolean }) => toggle({ data: v }),
    onSuccess: (r) => {
      qc.setQueryData(lq.player(slug).queryKey, (old: any) =>
        old ? { ...old, completed: r.done ? [...new Set([...old.completed, r.lessonId])] : old.completed.filter((x: string) => x !== r.lessonId) } : old);
      qc.invalidateQueries({ queryKey: ["me", "courses"] });
      qc.invalidateQueries({ queryKey: ["me", "student-feed"] });
      qc.invalidateQueries({ queryKey: ["me", "certificates"] });
      if (r.certificateCode) { toast.success("Course completed — your certificate is ready!"); qc.invalidateQueries({ queryKey: ["me", "player", slug] }); }
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const navigate = useNavigate();
  const watch = useQuery({ ...sq.watch(data?.course.id ?? ""), enabled: !!data?.isStudent, refetchOnMount: "always" });
  // Opened without a lesson in the address: go to the lesson watched most recently (else the first unfinished one),
  // and pin it in the address so finishing it doesn't swap the video under the student.
  const resolving = !lessonId && !!data?.isStudent && !watch.isFetchedAfterMount;
  useEffect(() => {
    if (lessonId || resolving || !data) return;
    const all = data.outline.flatMap((s) => s.lessons);
    const recent = Object.entries(watch.data ?? {}).sort((a, b) => (b[1].at ?? "").localeCompare(a[1].at ?? "")).map(([id]) => all.find((l) => l.id === id && !l.locked)).find(Boolean);
    let target = recent ?? all.find((l) => !data.completed.includes(l.id)) ?? all[0];
    if (recent && data.completed.includes(recent.id)) {
      const w = watch.data![recent.id]!;
      const after = all.slice(all.indexOf(recent) + 1).find((l) => !data.completed.includes(l.id) && !l.locked);
      if (after && (w.duration === 0 || w.position >= w.duration - 15)) target = after;
    }
    if (target) void navigate({ to: "/learn/$slug", params: { slug }, search: { lesson: target.id }, replace: true });
  }, [lessonId, resolving, data, watch.data, navigate, slug]);
  const timeRef = useRef<() => number>(() => 0);
  const seekRef = useRef<(s: number) => void>(() => undefined);
  const [tab, setTab] = useState<"about" | "notes" | "qa">("about");
  const onAuto = useCallback((r: { lessonId: string; certificateCode: string | null }) => {
    qc.setQueryData(lq.player(slug).queryKey, (old: any) => (old ? { ...old, completed: [...new Set([...old.completed, r.lessonId])] } : old));
    qc.invalidateQueries({ queryKey: ["me", "courses"] });
    qc.invalidateQueries({ queryKey: ["me", "watch"] });
    if (r.certificateCode) { toast.success("Course completed — your certificate is ready!"); qc.invalidateQueries({ queryKey: ["me", "player", slug] }); }
  }, [qc, slug]);
  if (!data) return null;
  if (resolving) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading…</div>;
  const flat = data.outline.flatMap((s) => s.lessons);
  const current = flat.find((l) => l.id === lessonId) ?? flat.find((l) => !data.completed.includes(l.id)) ?? flat[0];
  const idx = current ? flat.indexOf(current) : -1;
  const pct = progressPercent(data.completed.filter((id) => flat.some((l) => l.id === id)).length, flat.length);
  // Students get the stream from the Hatmee player; staff previews still have the raw link.
  const embed = current && !(current as any).has_video ? toEmbed(current.video_url) : null;
  const next = idx >= 0 && idx < flat.length - 1 ? flat[idx + 1]! : null;
  const done = current ? data.completed.includes(current.id) : false;

  return (
    <div className="flex min-h-screen flex-col bg-background lg:flex-row">
      <main className="flex-1">
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Link to={isApp ? "/app" : "/dashboard"} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />{isApp ? "Home" : "Dashboard"}</Link>
          <span className="truncate font-semibold">{data.course.title}</span>
        </div>
        {!data.canLearn && (
          <div className="m-4 rounded-lg border border-primary/40 bg-primary-soft p-4 text-sm">
            {isApp ? "This course is not active on your account." : <>You're viewing free previews only. <Link to="/courses/$slug" params={{ slug }} className="font-semibold text-primary underline">Enroll to unlock all lessons</Link>.</>}
          </div>
        )}
        {data.certificateCode && <CertificateBanner code={data.certificateCode} />}
        {!current ? (
          <p className="p-10 text-center text-muted-foreground">Lessons will appear here soon.</p>
        ) : (
          <div className="mx-auto max-w-4xl p-4 md:p-6">
            {current.locked && (
              <div className="rounded-lg border border-border bg-muted p-6 text-center text-sm">
                <Lock className="mx-auto mb-2 h-6 w-6" />This lesson unlocks on {new Date(current.unlocks_at!).toLocaleDateString()}.
              </div>
            )}
            {(current as any).has_video ? (
              <HatmeePlayer key={current.id} lessonId={current.id} title={current.title} onAutoComplete={data.isStudent ? onAuto : undefined} timeRef={timeRef} seekRef={seekRef}
                nextTitle={next && !next.locked ? next.title : null} onEnded={next && !next.locked ? () => navigate({ to: "/learn/$slug", params: { slug }, search: { lesson: next.id } }) : undefined} />
            ) : embed && <LessonVideo embed={embed} title={current.title} />}
            <h1 className="mt-5 text-2xl font-bold">{current.title}</h1>
            <div className="mt-4 flex flex-wrap gap-2">
              {data.canLearn && current.lesson_type !== "quiz" && current.lesson_type !== "assignment" && !current.locked && (
                <Button variant={done ? "outline" : "default"} disabled={m.isPending} onClick={() => m.mutate({ lessonId: current.id, done: !done })}>
                  {done ? <><CheckCircle2 className="mr-1 h-4 w-4" />Completed</> : "Mark as complete"}
                </Button>
              )}
              {current.attachment_url && (
                <Button asChild variant="outline"><a href={current.attachment_url} target="_blank" rel="noreferrer"><Download className="mr-1 h-4 w-4" />Resource</a></Button>
              )}
            </div>
            {data.canLearn && !current.locked ? (
              <div className="mt-6">
                <div role="tablist" className="flex gap-1 border-b border-border">
                  {([["about", "Lesson"], ["notes", "My notes"], ["qa", "Q&A"]] as const).map(([k, label]) => (
                    <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{label}</button>
                  ))}
                </div>
                <div className="pt-4">
                  {tab === "about" && (current.body ? <Markdown>{current.body}</Markdown> : <p className="text-sm text-muted-foreground">No written notes for this lesson.</p>)}
                  {tab === "notes" && <LessonNotes key={current.id} lessonId={current.id} getTime={(current as any).has_video ? () => timeRef.current() : undefined} seek={(s) => { seekRef.current(s); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
                  {tab === "qa" && <CourseDiscussion key={current.id} courseId={data.course.id} canPost={data.canLearn} lessonId={current.id} lessonTitle={current.title} embedded />}
                </div>
              </div>
            ) : current.body && <div className="mt-6"><Markdown>{current.body}</Markdown></div>}
            {!current.locked && current.lesson_type === "quiz" && <QuizPanel key={current.id} lessonId={current.id} slug={slug} canSubmit={data.isStudent} />}
            {!current.locked && current.lesson_type === "assignment" && <AssignmentPanel key={current.id} lessonId={current.id} slug={slug} canSubmit={data.isStudent} />}
            <div className="mt-8 flex justify-between">
              {idx > 0 ? <Button asChild variant="ghost"><Link to="/learn/$slug" params={{ slug }} search={{ lesson: flat[idx - 1]!.id }}><ChevronLeft className="h-4 w-4" />Previous</Link></Button> : <span />}
              {idx < flat.length - 1 && <Button asChild variant="ghost"><Link to="/learn/$slug" params={{ slug }} search={{ lesson: flat[idx + 1]!.id }}>Next<ChevronRight className="h-4 w-4" /></Link></Button>}
            </div>
          </div>
        )}
      </main>
      <aside className="border-t border-border bg-card lg:w-80 lg:border-l lg:border-t-0">
        <div className="p-4">
          <p className="text-sm font-semibold">Your progress: {pct}%</p>
          <Progress value={pct} className="mt-2" />
        </div>
        <CourseFeed courseId={data.course.id} />
        {data.canLearn && <ExamsPanel courseId={data.course.id} />}
        <nav className="pb-6">
          {data.outline.map((s) => (
            <div key={s.id ?? "none"}>
              <p className="px-4 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{s.title}</p>
              {s.lessons.map((l: any) => (
                <Link key={l.id} to="/learn/$slug" params={{ slug }} search={{ lesson: l.id }}
                  className={`flex items-center gap-2 px-4 py-2 text-sm hover:bg-muted ${current?.id === l.id ? "bg-primary-soft font-medium text-primary" : ""}`}>
                  {data.completed.includes(l.id) ? <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                  <span className="flex-1">{l.title}{!data.completed.includes(l.id) && (watch.data?.[l.id]?.pct ?? 0) > 0 && <span className="mt-1 block h-1 overflow-hidden rounded-full bg-muted"><span className="block h-full bg-primary/70" style={{ width: `${watch.data![l.id]!.pct}%` }} /></span>}</span>
                  {((!data.canLearn && !l.is_preview) || l.locked) && <Lock className="h-3 w-3" />}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    </div>
  );
}
