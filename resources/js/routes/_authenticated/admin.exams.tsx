import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SettingsHeader } from "@/components/admin/settings/parts";
import { adminBatches } from "@/lib/batches.functions";
import { bankDelete, bankImport, bankSave, eq, examDelete, examSave, type BankQuestion, type Exam } from "@/lib/exams.functions";

export const Route = createFileRoute("/_authenticated/admin/exams")({
  head: () => seoHead({ title: "Exams & question bank", description: "Question bank and timed exams.", path: "/admin/exams", noindex: true }),
  component: ExamsAdmin,
});

function ExamsAdmin() {
  const courses = useQuery({ queryKey: ["admin", "exam-courses"], queryFn: () => adminBatches() });
  const [cid, setCid] = useState("");
  const [tab, setTab] = useState<"exams" | "bank">("exams");
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Exams & question bank" description="Build a bank of questions per course, then create timed exams that draw random questions from it. Grading and the timer run on the server." />
    <select className="h-10 w-full max-w-md rounded-md border border-input bg-background px-3 text-sm" value={cid} onChange={(e) => setCid(e.target.value)}>
      <option value="">Choose a course…</option>{courses.data?.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
    {cid && <>
      <div className="flex gap-2">{(["exams", "bank"] as const).map((t) => <Button key={t} size="sm" variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)} className="capitalize">{t === "bank" ? "Question bank" : "Exams"}</Button>)}</div>
      {tab === "exams" ? <ExamsTab courseId={cid} /> : <BankTab courseId={cid} />}</>}
  </div>;
}

function ExamsTab({ courseId }: { courseId: string }) {
  const q = useQuery(eq.exams(courseId));
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Partial<Exam> | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "exams", courseId] });
  const del = useMutation({ mutationFn: examDelete, onSuccess: () => { toast.success("Deleted"); refresh(); } });
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">{q.data?.bank_size ?? 0} questions in the bank.</p>
    <Button onClick={() => setEdit({ duration_minutes: 30, pass_percent: 60, max_attempts: 1, question_count: 10, show_answers: true })}><Plus className="h-4 w-4" />New exam</Button>
    {q.data?.exams.map((e) => <div key={e.id} className="admin-card flex flex-wrap items-center justify-between gap-2 p-4">
      <div><p className="font-semibold">{e.title} <span className="text-xs font-normal text-muted-foreground">{e.is_published ? "published" : "draft"}{e.required_for_certificate ? " · required for certificate" : ""}</span></p>
        <p className="text-xs text-muted-foreground">{e.question_count} questions · {e.duration_minutes} min · pass {e.pass_percent}% · {e.attempts} submissions, {e.passes} passed</p></div>
      <div className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setEdit(e)}><Pencil className="h-4 w-4" /></Button>
        <Button size="sm" variant="ghost" onClick={() => { if (confirm("Delete this exam and all results?")) del.mutate(e.id); }}><Trash2 className="h-4 w-4" /></Button></div>
    </div>)}
    {edit && <ExamForm courseId={courseId} draft={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
  </div>;
}

function ExamForm({ courseId, draft, onClose, onSaved }: { courseId: string; draft: Partial<Exam>; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Partial<Exam>>(draft);
  const m = useMutation({ mutationFn: () => examSave({ ...d, courseId }), onSuccess: () => { toast.success("Saved"); onSaved(); }, onError: (e: Error) => toast.error(e.message) });
  const num = (k: keyof Exam, label: string) => <div className="space-y-1"><Label>{label}</Label><Input type="number" min={1} value={(d[k] as number) ?? ""} onChange={(e) => setD({ ...d, [k]: Number(e.target.value) })} /></div>;
  const chk = (k: "show_answers" | "is_published" | "required_for_certificate", label: string) => <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked ? 1 : 0 })} />{label}</label>;
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent>
    <DialogHeader><DialogTitle>{d.id ? "Edit exam" : "New exam"}</DialogTitle></DialogHeader>
    <div className="space-y-3">
      <div className="space-y-1"><Label>Title</Label><Input value={d.title ?? ""} onChange={(e) => setD({ ...d, title: e.target.value })} /></div>
      <div className="space-y-1"><Label>Instructions</Label><Textarea rows={2} value={d.instructions ?? ""} onChange={(e) => setD({ ...d, instructions: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">{num("question_count", "Questions drawn")}{num("duration_minutes", "Minutes")}{num("pass_percent", "Pass mark %")}{num("max_attempts", "Attempts")}</div>
      {chk("show_answers", "Show correct answers after submitting")}
      {chk("required_for_certificate", "Must be passed to earn the certificate")}
      {chk("is_published", "Published (visible to students)")}
      <Button disabled={m.isPending || !d.title} onClick={() => m.mutate()}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
    </div>
  </DialogContent></Dialog>;
}

function BankTab({ courseId }: { courseId: string }) {
  const q = useQuery(eq.bank(courseId));
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Partial<BankQuestion> | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin", "bank", courseId] }); void qc.invalidateQueries({ queryKey: ["admin", "exams", courseId] }); };
  const del = useMutation({ mutationFn: bankDelete, onSuccess: refresh });
  const imp = useMutation({ mutationFn: (csv: string) => bankImport(courseId, csv), onSuccess: (r) => { toast.success(`Imported ${r.imported}${r.bad_count ? `, ${r.bad_count} bad line(s): ${r.bad_lines.join(", ")}` : ""}`); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setEdit({ options: ["", "", "", ""], correct_index: 0 })}><Plus className="h-4 w-4" />Add question</Button>
      <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm"><Upload className="h-4 w-4" />Import CSV
        <input type="file" accept=".csv,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) imp.mutate(await f.text()); e.target.value = ""; }} /></label>
    </div>
    <p className="text-xs text-muted-foreground">CSV columns: question, option A, option B, option C, option D, correct (1–4), topic, explanation.</p>
    {q.data?.map((b, i) => <div key={b.id} className="admin-card flex items-start justify-between gap-2 p-3 text-sm">
      <div><p className="font-medium">{i + 1}. {b.question} {b.topic && <span className="text-xs font-normal text-muted-foreground">[{b.topic}]</span>}</p>
        <p className="text-xs text-muted-foreground">{b.options.map((o, j) => (j === b.correct_index ? `✔ ${o}` : o)).join("  ·  ")}</p></div>
      <div className="flex shrink-0"><Button size="sm" variant="ghost" onClick={() => setEdit(b)}><Pencil className="h-4 w-4" /></Button>
        <Button size="sm" variant="ghost" onClick={() => { if (confirm("Delete question?")) del.mutate(b.id); }}><Trash2 className="h-4 w-4" /></Button></div>
    </div>)}
    {edit && <QuestionForm courseId={courseId} draft={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
  </div>;
}

function QuestionForm({ courseId, draft, onClose, onSaved }: { courseId: string; draft: Partial<BankQuestion>; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Partial<BankQuestion>>(draft);
  const opts = d.options ?? [];
  const m = useMutation({ mutationFn: () => bankSave({ ...d, courseId }), onSuccess: () => { toast.success("Saved"); onSaved(); }, onError: (e: Error) => toast.error(e.message) });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent>
    <DialogHeader><DialogTitle>{d.id ? "Edit question" : "New question"}</DialogTitle></DialogHeader>
    <div className="space-y-3">
      <Textarea rows={2} placeholder="Question" value={d.question ?? ""} onChange={(e) => setD({ ...d, question: e.target.value })} />
      {opts.map((o, i) => <div key={i} className="flex items-center gap-2"><input type="radio" name="correct" checked={d.correct_index === i} onChange={() => setD({ ...d, correct_index: i })} aria-label="Correct answer" />
        <Input value={o} placeholder={`Option ${i + 1}`} onChange={(e) => setD({ ...d, options: opts.map((x, j) => (j === i ? e.target.value : x)) })} /></div>)}
      {opts.length < 8 && <Button size="sm" variant="outline" onClick={() => setD({ ...d, options: [...opts, ""] })}>Add option</Button>}
      <Input placeholder="Topic (optional)" value={d.topic ?? ""} onChange={(e) => setD({ ...d, topic: e.target.value })} />
      <Input placeholder="Explanation shown after the exam (optional)" value={d.explanation ?? ""} onChange={(e) => setD({ ...d, explanation: e.target.value })} />
      <Button disabled={m.isPending} onClick={() => m.mutate()}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
    </div>
  </DialogContent></Dialog>;
}
