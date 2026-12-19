import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarCheck, Loader2, Pencil, Plus, Trash2, Users } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SettingsHeader } from "@/components/admin/settings/parts";
import { bq, deleteBatch, markAttendance, saveBatch, setBatchStudents, type Batch } from "@/lib/batches.functions";

export const Route = createFileRoute("/_authenticated/admin/batches")({
  head: () => seoHead({ title: "Batches", description: "Live course batches, students and attendance.", path: "/admin/batches", noindex: true }),
  component: BatchesPage,
});

const STATUS_COLOR: Record<string, string> = { running: "bg-emerald-500/15 text-emerald-400", upcoming: "bg-amber-500/15 text-amber-400", completed: "bg-muted text-muted-foreground" };

function BatchesPage() {
  const q = useQuery(bq.list());
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Partial<Batch> | null>(null);
  const [studentsOf, setStudentsOf] = useState<Batch | null>(null);
  const [attOf, setAttOf] = useState<Batch | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin"] });
  const del = useMutation({ mutationFn: deleteBatch, onSuccess: () => { toast.success("Batch deleted"); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const close = useMutation({ mutationFn: (b: Batch) => saveBatch({ ...b, courseId: b.course_id, status: "completed" }), onSuccess: () => { toast.success("ব্যাচ বন্ধ হয়েছে। নতুন এনরোল আর এই ব্যাচে ঢুকবে না।"); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const liveCourses = (q.data?.courses ?? []).filter((c) => c.delivery !== "recorded");
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Batches" description="Live and hybrid courses run in batches. নতুন স্টুডেন্ট এনরোল করলে নিজে থেকেই চলমান/আসন্ন ব্যাচে যোগ হয়। এক ব্যাচের ক্লাস অন্য ব্যাচ দেখতে পায় না। ব্যাচ শেষ হলে ‘ব্যাচ বন্ধ করুন’ চাপুন, তারপর নতুন ব্যাচ খুললে নতুনরা সেখানে ঢুকবে।" />
    <Button onClick={() => setEdit({ status: "upcoming" })}><Plus className="h-4 w-4" />New batch</Button>
    {q.isLoading ? <Loader2 className="animate-spin" /> : !q.data?.batches.length ? <p className="text-sm text-muted-foreground">No batches yet. Set a course's delivery to Live or Hybrid, then create its first batch.</p> :
      <div className="grid gap-3 md:grid-cols-2">{q.data.batches.map((b) => <div key={b.id} className="admin-card space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div><p className="font-semibold">{b.name}</p><p className="text-xs text-muted-foreground">{b.course_title}</p></div>
          <Badge className={STATUS_COLOR[b.status]}>{b.status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">{b.schedule_text || "No schedule text"}{b.starts_on ? ` · ${b.starts_on}${b.ends_on ? ` → ${b.ends_on}` : ""}` : ""}</p>
        <p className="text-sm">{b.students}{b.capacity ? ` / ${b.capacity}` : ""} students · {b.sessions} classes</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setStudentsOf(b)}><Users className="h-4 w-4" />Students</Button>
          <Button size="sm" variant="outline" onClick={() => setAttOf(b)}><CalendarCheck className="h-4 w-4" />Attendance</Button>
          {b.status !== "completed" && <Button size="sm" variant="outline" disabled={close.isPending} onClick={() => { if (confirm("এই ব্যাচ বন্ধ করবেন? বর্তমান স্টুডেন্টরা আগের মতোই থাকবে, শুধু নতুন এনরোল আর এই ব্যাচে যোগ হবে না।")) close.mutate(b); }}>ব্যাচ বন্ধ করুন</Button>}
          <Button size="sm" variant="ghost" onClick={() => setEdit(b)}><Pencil className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" title="স্টুডেন্ট বা ক্লাস থাকলে ডিলিট করা যায় না" onClick={() => { if (confirm("Delete this batch? (শুধু ফাঁকা ব্যাচ ডিলিট করা যায়)")) del.mutate(b.id); }}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>)}</div>}
    {edit && <BatchForm draft={edit} courses={liveCourses} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
    {studentsOf && <StudentsDialog batch={studentsOf} onClose={() => { setStudentsOf(null); refresh(); }} />}
    {attOf && <AttendanceDialog batch={attOf} onClose={() => setAttOf(null)} />}
  </div>;
}

function BatchForm({ draft, courses, onClose, onSaved }: { draft: Partial<Batch>; courses: { id: string; title: string }[]; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Partial<Batch>>(draft);
  const m = useMutation({ mutationFn: () => saveBatch({ ...d, courseId: d.course_id }), onSuccess: () => { toast.success("Saved"); onSaved(); }, onError: (e: Error) => toast.error(e.message) });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent>
    <DialogHeader><DialogTitle>{d.id ? "Edit batch" : "New batch"}</DialogTitle></DialogHeader>
    <div className="space-y-3">
      {!d.id && <div className="space-y-1"><Label>Course (live / hybrid)</Label>
        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.course_id ?? ""} onChange={(e) => setD({ ...d, course_id: e.target.value })}>
          <option value="">Select…</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></div>}
      <div className="space-y-1"><Label>Batch name</Label><Input value={d.name ?? ""} placeholder="e.g. Batch 3 – Jan 2027" onChange={(e) => setD({ ...d, name: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label>Starts</Label><Input type="date" value={d.starts_on ?? ""} onChange={(e) => setD({ ...d, starts_on: e.target.value })} /></div>
        <div className="space-y-1"><Label>Ends</Label><Input type="date" value={d.ends_on ?? ""} onChange={(e) => setD({ ...d, ends_on: e.target.value })} /></div>
      </div>
      <div className="space-y-1"><Label>Class schedule</Label><Input value={d.schedule_text ?? ""} placeholder="Sat & Tue, 8:30 PM" onChange={(e) => setD({ ...d, schedule_text: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label>Seat limit (optional)</Label><Input type="number" min={1} value={d.capacity ?? ""} onChange={(e) => setD({ ...d, capacity: e.target.value ? Number(e.target.value) : null })} /></div>
        <div className="space-y-1"><Label>Status</Label>
          <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as Batch["status"] })}>
            <option value="upcoming">Upcoming</option><option value="running">Running</option><option value="completed">Completed</option></select></div>
      </div>
      <Button disabled={m.isPending || !d.name || (!d.id && !d.course_id)} onClick={() => m.mutate()}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
    </div>
  </DialogContent></Dialog>;
}

function StudentsDialog({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const q = useQuery(bq.students(batch.id));
  const qc = useQueryClient();
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const m = useMutation({
    mutationFn: (d: { add?: string[]; remove?: string[] }) => setBatchStudents({ batchId: batch.id, ...d }),
    onSuccess: (r) => { toast.success(`Added ${r.added}, removed ${r.removed}${r.skipped ? `, skipped ${r.skipped} (full / already in a batch)` : ""}`); setPick(new Set()); void qc.invalidateQueries({ queryKey: ["admin", "batch-students", batch.id] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const cand = (q.data?.candidates ?? []).filter((p) => (p.full_name + p.email + (p.phone ?? "")).toLowerCase().includes(filter.toLowerCase()));
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
    <DialogHeader><DialogTitle>{batch.name} — students</DialogTitle></DialogHeader>
    {q.isLoading ? <Loader2 className="animate-spin" /> : <div className="space-y-5">
      <div><p className="mb-2 text-sm font-semibold">In this batch ({q.data?.members.length})</p>
        {q.data?.members.map((p) => <div key={p.id} className="flex items-center justify-between border-b border-border py-1.5 text-sm"><span>{p.full_name} <span className="text-xs text-muted-foreground">{p.phone || p.email}</span></span>
          <Button size="sm" variant="ghost" onClick={() => m.mutate({ remove: [p.id] })}>Remove</Button></div>)}
        {!q.data?.members.length && <p className="text-xs text-muted-foreground">Nobody yet.</p>}</div>
      <div><p className="mb-2 text-sm font-semibold">Enrolled students without a batch ({q.data?.candidates.length})</p>
        <Input placeholder="Search name, phone, email" value={filter} onChange={(e) => setFilter(e.target.value)} className="mb-2" />
        <div className="max-h-60 overflow-y-auto">{cand.map((p) => <label key={p.id} className="flex cursor-pointer items-center gap-2 border-b border-border py-1.5 text-sm">
          <input type="checkbox" checked={pick.has(p.id)} onChange={(e) => { const n = new Set(pick); e.target.checked ? n.add(p.id) : n.delete(p.id); setPick(n); }} />{p.full_name}<span className="text-xs text-muted-foreground">{p.phone || p.email}</span></label>)}</div>
        <div className="mt-2 flex gap-2">
          <Button size="sm" disabled={!pick.size || m.isPending} onClick={() => m.mutate({ add: [...pick] })}>Add {pick.size || ""} selected</Button>
          <Button size="sm" variant="outline" disabled={!cand.length || m.isPending} onClick={() => m.mutate({ add: cand.map((p) => p.id) })}>Add all shown</Button></div></div>
    </div>}
  </DialogContent></Dialog>;
}

function AttendanceDialog({ batch, onClose }: { batch: Batch; onClose: () => void }) {
  const sessions = useQuery(bq.sessions(batch.id));
  const report = useQuery(bq.report({ batchId: batch.id }));
  const [sid, setSid] = useState<string | null>(null);
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
    <DialogHeader><DialogTitle>{batch.name} — attendance</DialogTitle></DialogHeader>
    {sid ? <Sheet sessionId={sid} onBack={() => setSid(null)} /> : <div className="space-y-5">
      <div><p className="mb-2 text-sm font-semibold">Classes</p>
        {sessions.data?.map((s) => <button key={s.id} onClick={() => setSid(s.id)} className="flex w-full items-center justify-between border-b border-border py-2 text-left text-sm hover:bg-muted/30">
          <span>{s.title} <span className="text-xs text-muted-foreground">{new Date(s.starts_at.replace(" ", "T") + "Z").toLocaleString()}</span></span><span className="text-xs">{s.present} present</span></button>)}
        {sessions.data && !sessions.data.length && <p className="text-xs text-muted-foreground">No classes scheduled for this batch. Add one from Live &amp; announcements and choose this batch.</p>}</div>
      <div><p className="mb-2 text-sm font-semibold">Student summary ({report.data?.total ?? 0} classes held)</p>
        {report.data?.students.map((p) => <div key={p.id} className="flex items-center justify-between border-b border-border py-1.5 text-sm"><span>{p.full_name}</span>
          <span className={p.percent !== null && p.percent < 60 ? "text-amber-400" : ""}>{p.attended}/{report.data!.total}{p.percent !== null ? ` · ${p.percent}%` : ""}</span></div>)}</div>
    </div>}
  </DialogContent></Dialog>;
}

function Sheet({ sessionId, onBack }: { sessionId: string; onBack: () => void }) {
  const q = useQuery(bq.sheet(sessionId));
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: (v: { userId: string; status: "present" | "late" | "absent" | "clear" }) => markAttendance({ sessionId, marks: [v] }), onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin"] }), onError: (e: Error) => toast.error(e.message) });
  return <div className="space-y-3"><Button size="sm" variant="ghost" onClick={onBack}>← Back</Button><p className="font-semibold">{q.data?.session.title}</p>
    {q.data?.students.map((p) => <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-1.5 text-sm">
      <span>{p.full_name}{p.source === "join" && <span className="ml-1 text-[10px] text-muted-foreground">(joined via link)</span>}</span>
      <div className="flex gap-1">{(["present", "late", "absent"] as const).map((s) => <Button key={s} size="sm" variant={p.status === s ? "default" : "outline"} className="capitalize" onClick={() => m.mutate({ userId: p.id, status: p.status === s ? "clear" : s })}>{s}</Button>)}</div></div>)}
  </div>;
}
