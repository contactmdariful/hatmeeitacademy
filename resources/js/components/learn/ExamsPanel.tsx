import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { eq, startExam, submitExam, examResult, type ExamResult, type ExamSession } from "@/lib/exams.functions";

/** Exams for a course, shown in the learn sidebar. The timer is only a display: the server enforces the deadline. */
export function ExamsPanel({ courseId }: { courseId: string }) {
  const q = useQuery(eq.mine(courseId));
  const qc = useQueryClient();
  const [session, setSession] = useState<ExamSession | null>(null);
  const [result, setResult] = useState<ExamResult | null>(null);
  const start = useMutation({ mutationFn: startExam, onSuccess: setSession, onError: (e: Error) => toast.error(e.message) });
  const view = useMutation({ mutationFn: examResult, onSuccess: setResult, onError: (e: Error) => toast.error(e.message) });
  const done = (r: ExamResult) => { setSession(null); setResult(r); void qc.invalidateQueries({ queryKey: ["me"] }); void qc.invalidateQueries({ queryKey: ["learn"] }); };
  if (!q.data?.length) return null;
  return <div className="space-y-2 border-t border-border p-4">
    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Exams</p>
    {q.data.map((e) => <div key={e.id} className="rounded-md border border-border p-3 text-sm">
      <p className="flex items-center gap-1 font-medium">{e.passed ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Award className="h-4 w-4 text-muted-foreground" />}{e.title}{e.required && <span className="ml-1 rounded bg-primary-soft px-1.5 text-[10px] text-primary">needed for certificate</span>}</p>
      <p className="mt-1 text-xs text-muted-foreground">{e.question_count} questions · {e.duration_minutes} min · pass {e.pass_percent}% · attempts {e.attempts_used}/{e.max_attempts}{e.best !== null ? ` · best ${e.best}%` : ""}</p>
      <div className="mt-2 flex gap-2">
        {(e.in_progress || e.attempts_used < e.max_attempts) && <Button size="sm" disabled={start.isPending} onClick={() => start.mutate(e.id)}>{start.isPending && <Loader2 className="animate-spin" />}{e.in_progress ? "Continue" : e.attempts_used ? "Retake" : "Start exam"}</Button>}
        {e.last_attempt && <Button size="sm" variant="outline" onClick={() => view.mutate(e.last_attempt!)}>Last result</Button>}
      </div>
    </div>)}
    {session && <Taking s={session} onDone={done} />}
    {result && <Dialog open onOpenChange={(o) => !o && setResult(null)}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
      <DialogHeader><DialogTitle>{result.passed ? "Passed 🎉" : "Not passed"} — {result.percent}%</DialogTitle></DialogHeader>
      <p className="text-sm text-muted-foreground">{result.score} of {result.total} correct (pass mark {result.pass_percent}%). {result.attempts_left ? `${result.attempts_left} attempt(s) left.` : "No attempts left."}</p>
      {result.review?.map((r, i) => <div key={i} className="rounded-md border border-border p-3 text-sm">
        <p className="font-medium">{i + 1}. {r.question}</p>
        {r.options.map((o, j) => <p key={j} className={`mt-1 flex items-center gap-1 ${j === r.correct_index ? "text-emerald-400" : j === r.chosen ? "text-red-400" : "text-muted-foreground"}`}>
          {j === r.correct_index ? <CheckCircle2 className="h-3.5 w-3.5" /> : j === r.chosen ? <XCircle className="h-3.5 w-3.5" /> : <span className="w-3.5" />}{o}</p>)}
        {r.explanation && <p className="mt-2 text-xs text-muted-foreground">{r.explanation}</p>}
      </div>)}
    </DialogContent></Dialog>}
  </div>;
}

function Taking({ s, onDone }: { s: ExamSession; onDone: (r: ExamResult) => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({ ...s.saved });
  const [left, setLeft] = useState(() => Math.max(0, Math.floor((new Date(s.ends_at).getTime() - Date.now()) / 1000)));
  const sent = useRef(false);
  const m = useMutation({ mutationFn: () => submitExam(s.attemptId, answers), onSuccess: onDone, onError: (e: Error) => { sent.current = false; toast.error(e.message); } });
  const submit = () => { if (sent.current) return; sent.current = true; m.mutate(); };
  useEffect(() => { const t = setInterval(() => setLeft((v) => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (left === 0) submit(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [left]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
  return <Dialog open onOpenChange={() => { /* cannot be dismissed mid-exam */ }}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
    <DialogHeader><DialogTitle className="flex items-center justify-between gap-2"><span>{s.title}</span><span className={`flex items-center gap-1 text-sm ${left < 60 ? "text-red-400" : ""}`}><Clock className="h-4 w-4" />{mm}:{ss}</span></DialogTitle></DialogHeader>
    {s.questions.map((q, i) => <div key={q.id} className="space-y-2 border-b border-border pb-3">
      <p className="text-sm font-medium">{i + 1}. {q.question}</p>
      {q.options.map((o, j) => <label key={j} className="flex cursor-pointer items-center gap-2 text-sm"><input type="radio" name={q.id} checked={answers[q.id] === j} onChange={() => setAnswers({ ...answers, [q.id]: j })} />{o}</label>)}
    </div>)}
    <Button disabled={m.isPending} onClick={() => { if (Object.keys(answers).length >= s.questions.length || confirm("Some questions are unanswered. Submit anyway?")) submit(); }}>{m.isPending && <Loader2 className="animate-spin" />}Submit exam</Button>
  </DialogContent></Dialog>;
}
