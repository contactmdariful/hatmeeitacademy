import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { CalendarClock, CalendarDays, ExternalLink, Pencil, Plus, Trash2, Users, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClassroomFeed } from "@/components/admin/ClassroomFeed";
import { BatchesPanel, AttendanceSheet } from "@/components/admin/BatchesPanel";
import { bq, type LiveOverviewRow } from "@/lib/batches.functions";
import { deleteFeedItem, learnq, saveLiveSession } from "@/lib/learning.functions";

export const Route = createFileRoute("/_authenticated/admin/classroom")({
  head: () => ({ meta: [{ title: "Live classes — Hatmee Admin" }, { name: "robots", content: "noindex" }] }),
  validateSearch: (s: Record<string, unknown>) => ({ tab: s.tab === "batches" || s.tab === "announcements" ? (s.tab as "batches" | "announcements") : undefined }),
  component: LivePage,
});

const local = (s: string) => new Date(String(s).replace(" ", "T") + "Z");
const dayKey = (d: Date) => d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" });

function LivePage() {
  const search = Route.useSearch();
  const nav = Route.useNavigate();
  const tab = search.tab ?? "classes";
  const tabs: Array<[string, string]> = [["classes", "Classes"], ["batches", "Batches"], ["announcements", "Announcements"]];
  return (
    <div className="max-w-[1200px] space-y-5">
      <div><h1 className="text-2xl font-bold">Live classes</h1><p className="text-sm text-muted-foreground">Schedule classes, run batches, take attendance and post announcements — all in one place.</p></div>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => nav({ search: { tab: id === "classes" ? undefined : (id as "batches" | "announcements") } })} className={`rounded-full px-4 py-2 text-sm font-bold transition ${tab === id ? "bg-gradient-to-br from-[#FF8A2A] to-[#FF5B14] text-white shadow" : "border border-border bg-card text-muted-foreground hover:text-[#E24E0B]"}`}>{label}</button>)}
      </div>
      {tab === "classes" && <ClassesTab />}
      {tab === "batches" && <BatchesPanel />}
      {tab === "announcements" && <AnnouncementsTab />}
    </div>
  );
}

function AnnouncementsTab() {
  const courses = useQuery(learnq.teachCourses());
  const [courseId, setCourseId] = useState("");
  return <div className="space-y-4">
    <Select value={courseId} onValueChange={setCourseId}>
      <SelectTrigger className="max-w-md"><SelectValue placeholder={courses.isLoading ? "Loading…" : "Choose a course"} /></SelectTrigger>
      <SelectContent>{(courses.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
    </Select>
    {courseId ? <ClassroomFeed courseId={courseId} only="announcements" /> : <p className="v5-card p-8 text-center text-sm text-muted-foreground">Choose a course to post or manage its announcements. Enrolled students see them in the course player.</p>}
  </div>;
}

function ClassesTab() {
  const q = useQuery(bq.overview());
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"upcoming" | "past" | "all">("upcoming");
  const [course, setCourse] = useState("all");
  const [edit, setEdit] = useState<Partial<LiveOverviewRow> | null>(null);
  const [att, setAtt] = useState<LiveOverviewRow | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin"] }); void qc.invalidateQueries({ queryKey: ["me"] }); };
  const delFn = useServerFn(deleteFeedItem);
  const del = useMutation({ mutationFn: (id: string) => delFn({ data: { kind: "live", id } }), onSuccess: () => { toast.success("Class deleted"); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const now = Date.now();
  const all = q.data?.sessions ?? [];
  const courses = [...new Map(all.map((s) => [s.course_id, s.course_title])).entries()];
  const rows = all.filter((s) => (course === "all" || s.course_id === course) && (filter === "all" || (filter === "upcoming") === (local(s.starts_at).getTime() + s.duration_minutes * 60000 >= now)));
  if (filter === "past") rows.reverse();
  const groups = new Map<string, LiveOverviewRow[]>();
  rows.forEach((s) => { const k = dayKey(local(s.starts_at)); groups.set(k, [...(groups.get(k) ?? []), s]); });
  const sum = q.data?.summary;
  const kpis = [
    { k: "k-or", icon: CalendarClock, label: "Upcoming classes", v: sum?.upcoming ?? 0 },
    { k: "k-bl", icon: CalendarDays, label: "Next 7 days", v: sum?.thisWeek ?? 0 },
    { k: "k-gr", icon: Users, label: "Running batches", v: sum?.runningBatches ?? 0 },
    { k: "k-am", icon: Video, label: "Batches starting soon", v: sum?.openBatches ?? 0 },
  ];
  return <div className="space-y-5">
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{kpis.map((c) => <div key={c.label} className={`v5-kpi ${c.k} p-4`}><span className="v5-chip h-10 w-10"><c.icon className="h-5 w-5" /></span><p className="mt-3 text-xs font-bold text-muted-foreground">{c.label}</p><p className="mt-0.5 text-2xl font-extrabold">{c.v}</p></div>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2">
        {(["upcoming", "past", "all"] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3.5 py-1.5 text-sm font-bold capitalize ${filter === f ? "bg-[#FFF1E6] text-[#E24E0B]" : "text-muted-foreground hover:text-[#E24E0B]"}`}>{f}</button>)}
        <Select value={course} onValueChange={setCourse}><SelectTrigger aria-label="Course" className="h-9 w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All courses</SelectItem>{courses.map(([id, t]) => <SelectItem key={id} value={id}>{t}</SelectItem>)}</SelectContent></Select>
      </div>
      <Button onClick={() => setEdit({})}><Plus />Schedule class</Button>
    </div>
    {!rows.length && <p className="v5-card p-10 text-center text-sm text-muted-foreground">{q.isLoading ? "Loading…" : filter === "upcoming" ? "No upcoming classes. Use “Schedule class” to add one." : "No classes found."}</p>}
    {[...groups.entries()].map(([day, items]) => <section key={day} className="space-y-2">
      <h2 className="text-sm font-extrabold text-muted-foreground">{day}</h2>
      <div className="v5-card divide-y divide-border">
        {items.map((s) => {
          const d = local(s.starts_at);
          const ended = d.getTime() + s.duration_minutes * 60000 < now;
          return <div key={s.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="w-20 shrink-0"><p className="text-lg font-extrabold">{d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</p><p className="text-xs text-muted-foreground">{s.duration_minutes} min</p></div>
            <div className="min-w-0 flex-1"><p className="truncate font-bold">{s.title}</p><p className="truncate text-xs text-muted-foreground">{s.course_title} · {s.batch_name ?? "All students"}</p></div>
            <span className={`v5-pill ${ended ? "v5-soft k-bl" : "v5-up"}`}>{ended ? `${s.present} attended` : "Scheduled"}</span>
            <div className="flex flex-wrap gap-1">
              {s.join_url && <Button size="sm" variant="outline" asChild><a href={s.join_url} target="_blank" rel="noreferrer"><ExternalLink />Link</a></Button>}
              <Button size="sm" variant="outline" onClick={() => setAtt(s)}><Users />Attendance</Button>
              <Button size="sm" variant="ghost" aria-label="Edit class" onClick={() => setEdit(s)}><Pencil /></Button>
              <Button size="sm" variant="ghost" aria-label="Delete class" onClick={() => confirm("Delete this class? Attendance records for it will be removed.") && del.mutate(s.id)}><Trash2 /></Button>
            </div>
          </div>;
        })}
      </div>
    </section>)}
    {edit && <ClassDialog draft={edit} courses={courses} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
    {att && <Dialog open onOpenChange={(o) => !o && setAtt(null)}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Attendance — {att.title}</DialogTitle></DialogHeader><AttendanceSheet sessionId={att.id} onBack={() => setAtt(null)} /></DialogContent></Dialog>}
  </div>;
}

function ClassDialog({ draft, onClose, onSaved }: { draft: Partial<LiveOverviewRow>; courses: [string, string][]; onClose: () => void; onSaved: () => void }) {
  const allCourses = useQuery(learnq.teachCourses());
  const toLocalInput = (s?: string) => { if (!s) return ""; const d = local(s); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const [f, setF] = useState({ course: draft.course_id ?? "", title: draft.title ?? "", starts: toLocalInput(draft.starts_at), duration: String(draft.duration_minutes ?? 60), join: draft.join_url ?? "", rec: draft.recording_url ?? "", batch: draft.batch_id ?? "" });
  const batches = useQuery({ ...bq.list(f.course || undefined), enabled: !!f.course });
  const saveFn = useServerFn(saveLiveSession);
  const m = useMutation({
    mutationFn: () => saveFn({ data: { id: draft.id, courseId: f.course, title: f.title, starts_at: new Date(f.starts).toISOString(), duration_minutes: Number(f.duration) || 60, join_url: f.join, recording_url: f.rec, batchId: f.batch || undefined } }),
    onSuccess: () => { toast.success(draft.id ? "Class saved" : "Class scheduled"); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto">
    <DialogHeader><DialogTitle>{draft.id ? "Edit class" : "Schedule a live class"}</DialogTitle></DialogHeader>
    <div className="space-y-3">
      {!draft.id && <div className="space-y-1"><Label>Course</Label><Select value={f.course} onValueChange={(v) => setF({ ...f, course: v, batch: "" })}><SelectTrigger><SelectValue placeholder="Choose a course" /></SelectTrigger><SelectContent>{(allCourses.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent></Select></div>}
      <div className="space-y-1"><Label>Title</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1"><Label>Starts</Label><Input type="datetime-local" value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} /></div>
        <div className="space-y-1"><Label>Minutes</Label><Input type="number" min={5} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} /></div>
      </div>
      <div className="space-y-1"><Label>Join link (Zoom / Meet)</Label><Input value={f.join} onChange={(e) => setF({ ...f, join: e.target.value })} /></div>
      {(batches.data?.batches ?? []).length > 0 && <div className="space-y-1"><Label>Batch</Label>
        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={f.batch} onChange={(e) => setF({ ...f, batch: e.target.value })}><option value="">All students of this course</option>{batches.data!.batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
      <div className="space-y-1"><Label>Recording link (after class)</Label><Input value={f.rec} onChange={(e) => setF({ ...f, rec: e.target.value })} /></div>
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button disabled={!f.course || !f.title || !f.starts || m.isPending} onClick={() => m.mutate()}>{draft.id ? "Save" : "Schedule"}</Button></div>
    </div>
  </DialogContent></Dialog>;
}
