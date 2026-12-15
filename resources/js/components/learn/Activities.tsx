import { JoinLiveButton } from "@/components/learn/JoinLiveButton";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Award, CalendarClock, Megaphone, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/site/Markdown";
import { learnq, submitAssignment, submitQuiz } from "@/lib/learning.functions";

function useAfterSubmit(slug: string, lessonId: string) {
  const qc = useQueryClient();
  return (certificateCode: string | null) => {
    qc.invalidateQueries({ queryKey: ["me", "activity", lessonId] });
    qc.invalidateQueries({ queryKey: ["me", "player", slug] });
    qc.invalidateQueries({ queryKey: ["me", "courses"] });
    qc.invalidateQueries({ queryKey: ["me", "certificates"] });
    qc.invalidateQueries({ queryKey: ["me", "assignments"] });
    qc.invalidateQueries({ queryKey: ["me", "student-feed"] });
    if (certificateCode) toast.success("Course complete — your certificate is ready!");
  };
}

export function QuizPanel({ lessonId, slug, canSubmit }: { lessonId: string; slug: string; canSubmit: boolean }) {
  const q = useQuery(learnq.activity(lessonId));
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [result, setResult] = useState<null | { score: number; total: number; percent: number; passed: boolean }>(null);
  const submit = useServerFn(submitQuiz);
  const after = useAfterSubmit(slug, lessonId);
  const m = useMutation({
    mutationFn: (n: number) => submit({ data: { lessonId, answers: Array.from({ length: n }, (_, i) => answers[i] ?? null) } }),
    onSuccess: (r) => { setResult(r); after(r.certificateCode); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading quiz…</p>;
  if (q.error) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;
  const d = q.data;
  if (!d || d.kind !== "quiz") return null;
  if (!d.questions.length) return <p className="text-sm text-muted-foreground">This quiz has no questions yet.</p>;
  const best = d.attempts.find((a: any) => a.passed);
  return (
    <div className="mt-6 space-y-5">
      <p className="text-sm text-muted-foreground">Pass mark: {d.passPercent}%. {best ? "You've already passed — you can retake it anytime." : ""}</p>
      {d.questions.map((qq, i) => (
        <fieldset key={qq.id} className="rounded-lg border border-border p-4">
          <legend className="px-1 font-medium">{i + 1}. {qq.question}</legend>
          <div className="mt-2 space-y-2">
            {qq.options.map((o, j) => (
              <label key={j} className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${answers[i] === j ? "border-primary bg-primary-soft" : "border-border"}`}>
                <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers({ ...answers, [i]: j })} className="accent-primary" />
                {o}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {result && (
        <div className={`rounded-lg p-4 text-sm ${result.passed ? "bg-primary-soft text-primary" : "bg-muted"}`}>
          You scored {result.score}/{result.total} ({result.percent}%). {result.passed ? "Passed!" : "Not passed yet — review the lesson and try again."}
        </div>
      )}
      {canSubmit ? (
        <Button disabled={m.isPending || Object.keys(answers).length < d.questions.length} onClick={() => m.mutate(d.questions.length)}>
          {m.isPending ? "Submitting…" : result ? "Submit again" : "Submit answers"}
        </Button>
      ) : <p className="text-sm text-muted-foreground">Enroll to take this quiz.</p>}
    </div>
  );
}

export function AssignmentPanel({ lessonId, slug, canSubmit }: { lessonId: string; slug: string; canSubmit: boolean }) {
  const q = useQuery(learnq.activity(lessonId));
  const sub = q.data?.kind === "assignment" ? q.data.submission : null;
  const [body, setBody] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const submit = useServerFn(submitAssignment);
  const after = useAfterSubmit(slug, lessonId);
  const m = useMutation({
    mutationFn: () => submit({ data: { lessonId, body: body ?? sub?.body ?? "", link_url: link ?? sub?.link_url ?? "" } }),
    onSuccess: (r) => { toast.success("Assignment submitted"); after(r.certificateCode); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (sub?.status === "graded")
    return (
      <div className="mt-6 space-y-2 rounded-lg border border-border p-4">
        <p className="font-semibold">Grade: {sub.grade}/100</p>
        {sub.feedback && <div className="text-sm"><Markdown>{sub.feedback}</Markdown></div>}
        <details className="text-sm text-muted-foreground"><summary>Your submission</summary><p className="mt-2 whitespace-pre-wrap">{sub.body}</p></details>
      </div>
    );
  if (!canSubmit) return <p className="mt-6 text-sm text-muted-foreground">Enroll to submit this assignment.</p>;
  return (
    <div className="mt-6 space-y-3">
      {sub && <p className="text-sm text-muted-foreground">Submitted — waiting for your mentor's review. You can update it until it's graded.</p>}
      <Textarea rows={8} placeholder="Write your answer…" value={body ?? sub?.body ?? ""} onChange={(e) => setBody(e.target.value)} maxLength={20000} />
      <Input placeholder="Link to your work (Google Drive, GitHub…) — optional" value={link ?? sub?.link_url ?? ""} onChange={(e) => setLink(e.target.value)} />
      <Button disabled={m.isPending || !(body ?? sub?.body ?? "").trim()} onClick={() => m.mutate()}>{m.isPending ? "Submitting…" : sub ? "Update submission" : "Submit assignment"}</Button>
    </div>
  );
}

export function CourseFeed({ courseId }: { courseId: string }) {
  const q = useQuery(learnq.feed(courseId));
  if (!q.data) return null;
  const now = Date.now();
  const upcoming = q.data.live.filter((l: any) => new Date(l.starts_at).getTime() + l.duration_minutes * 60000 > now);
  const past = q.data.live.filter((l: any) => !upcoming.includes(l) && l.recording_url);
  if (!q.data.announcements.length && !upcoming.length && !past.length) return null;
  return (
    <div className="space-y-3 border-t border-border p-4 text-sm">
      {upcoming.map((l: any) => (
        <div key={l.id} className="rounded-md bg-primary-soft p-3">
          <p className="flex items-center gap-1 font-semibold"><CalendarClock className="h-4 w-4 text-primary" />{l.title}</p>
          <p className="text-xs text-muted-foreground">{new Date(l.starts_at).toLocaleString()} · {l.duration_minutes} min</p>
          {l.has_link && <div className="mt-2"><JoinLiveButton sessionId={l.id} label="Join live class" /></div>}
        </div>
      ))}
      {past.map((l: any) => (
        <a key={l.id} href={l.recording_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary underline"><Video className="h-4 w-4" />Recording: {l.title}</a>
      ))}
      {q.data.announcements.slice(0, 3).map((a: any) => (
        <div key={a.id}>
          <p className="flex items-center gap-1 font-semibold"><Megaphone className="h-4 w-4 text-primary" />{a.title}</p>
          <p className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleDateString()}</p>
          {a.body && <div className="mt-1 text-xs"><Markdown>{a.body}</Markdown></div>}
        </div>
      ))}
    </div>
  );
}

export function CertificateBanner({ code }: { code: string }) {
  return (
    <div className="m-4 flex items-center gap-3 rounded-lg border border-primary/40 bg-primary-soft p-4 text-sm">
      <Award className="h-6 w-6 text-primary" />
      <span className="flex-1">You completed this course!</span>
      <Button asChild size="sm"><Link to="/certificates/$code" params={{ code }}>View certificate</Link></Button>
    </div>
  );
}
