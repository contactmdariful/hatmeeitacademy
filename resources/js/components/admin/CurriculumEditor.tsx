import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteCurriculumItem, lq, saveLesson, saveSection } from "@/lib/lms.functions";
import { toEmbed } from "@/lib/lms-rules";
import { deleteQuestion, learnq, saveQuestion } from "@/lib/learning.functions";

type Lesson = any;

export function CurriculumEditor({ courseId }: { courseId: string }) {
  const q = useQuery(lq.curriculum(courseId));
  const qc = useQueryClient();
  const key = lq.curriculum(courseId).queryKey;
  const refresh = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["public"] }); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({queryKey:["mentor"]}); };
  const saveSec = useServerFn(saveSection);
  const del = useServerFn(deleteCurriculumItem);
  const [newSection, setNewSection] = useState("");
  const [editing, setEditing] = useState<Lesson | null>(null);
  const [quiz, setQuiz] = useState<Lesson | null>(null);
  const addSec = useMutation({
    mutationFn: () => saveSec({ data: { courseId, title: newSection, sort_order: (q.data?.sections.length ?? 0) * 10 } }),
    onSuccess: (saved) => { qc.setQueryData<any>(key, (old: any) => old ? { ...old, sections: [...old.sections, saved] } : old); setNewSection(""); refresh(); toast.success("Section added"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rename = useMutation({
    mutationFn: (s: any) => saveSec({ data: { id: s.id, courseId, title: s.title, sort_order: s.sort_order } }),
    onSuccess: () => { refresh(); toast.success("Section saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (v: { kind: "section" | "lesson"; id: string }) => del({ data: v }),
    onSuccess: () => { refresh(); toast.success("Deleted"); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (q.isLoading || !q.data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const { sections, lessons } = q.data;
  const groups = [{ id: null as string | null, title: "Without section", sort_order: -1 }, ...sections];
  const nextOrder = (lessons.length + 1) * 10;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Input placeholder="New section title" value={newSection} onChange={(e) => setNewSection(e.target.value)} className="max-w-sm" />
        <Button variant="outline" disabled={!newSection.trim() || addSec.isPending} onClick={() => addSec.mutate()}><Plus className="mr-1 h-4 w-4" />Add section</Button>
        <Button onClick={() => setEditing({ section_id: sections[0]?.id ?? null, lesson_type: "video", is_published: true, is_preview: false, sort_order: nextOrder, body: "" })}><Plus className="mr-1 h-4 w-4" />Add lesson</Button>
      </div>
      {groups.map((s) => {
        const ls = lessons.filter((l: any) => (l.section_id ?? null) === s.id);
        if (s.id === null && !ls.length) return null;
        return (
          <Card key={s.id ?? "none"}>
            <CardHeader className="flex-row items-center gap-2 space-y-0">
              {s.id ? (
                <>
                  <Input defaultValue={s.title} className="max-w-sm font-semibold" onBlur={(e) => e.target.value.trim() && e.target.value !== s.title && rename.mutate({ ...s, title: e.target.value.trim() })} />
                  <Input type="number" defaultValue={s.sort_order} className="w-20" title="Order" onBlur={(e) => Number(e.target.value) !== s.sort_order && rename.mutate({ ...s, sort_order: Number(e.target.value) || 0 })} />
                  <Button variant="ghost" size="icon" aria-label="Delete section" onClick={() => s.id && confirm("Delete this section? Its lessons are kept without a section.") && remove.mutate({ kind: "section", id: s.id })}><Trash2 className="h-4 w-4" /></Button>
                </>
              ) : <CardTitle className="text-base">{s.title}</CardTitle>}
            </CardHeader>
            <CardContent className="space-y-1">
              {ls.length === 0 && <p className="text-sm text-muted-foreground">No lessons yet.</p>}
              {ls.map((l: any) => (
                <div key={l.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <span className="w-10 text-xs text-muted-foreground">#{l.sort_order}</span>
                  <span className="flex-1 font-medium">{l.title}</span>
                  {l.is_preview && <span className="rounded bg-primary-soft px-2 text-xs text-primary">preview</span>}
                  {!l.is_published && <span className="rounded bg-muted px-2 text-xs">hidden</span>}
                  <span className="rounded bg-muted px-2 text-xs capitalize">{l.lesson_type}</span>
                  {l.drip_days > 0 && <span className="text-xs text-muted-foreground">day {l.drip_days}</span>}
                  {l.lesson_type === "quiz" && <Button variant="outline" size="sm" onClick={() => setQuiz(l)}>Questions</Button>}
                  <Button variant="ghost" size="icon" aria-label="Edit lesson" onClick={() => setEditing(l)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" aria-label="Delete lesson" onClick={() => confirm("Delete this lesson?") && remove.mutate({ kind: "lesson", id: l.id })}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </CardContent>
          </Card>
        );
      })}
      {quiz && <QuestionsDialog lesson={quiz} onClose={() => setQuiz(null)} />}
      {editing && <LessonDialog courseId={courseId} lesson={editing} sections={sections} onClose={() => setEditing(null)} onSaved={refresh} />}
    </div>
  );
}

function LessonDialog({ courseId, lesson, sections, onClose, onSaved }: { courseId: string; lesson: Lesson; sections: any[]; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({
    title: lesson.title ?? "", section_id: lesson.section_id ?? null, lesson_type: lesson.lesson_type ?? "video",
    video_url: lesson.video_url ?? "", body: lesson.body ?? "", attachment_url: lesson.attachment_url ?? "",
    duration_minutes: lesson.duration_minutes ?? "", pass_percent: lesson.pass_percent ?? 60, drip_days: lesson.drip_days ?? 0, is_preview: !!lesson.is_preview, is_published: lesson.is_published !== false, sort_order: lesson.sort_order ?? 0,
  });
  const qc = useQueryClient();
  const save = useServerFn(saveLesson);
  const m = useMutation({
    mutationFn: () => save({ data: {
      id: lesson.id, courseId, ...v, section_id: v.section_id || null,
      video_url: v.video_url || null, attachment_url: v.attachment_url || null,
      duration_minutes: v.duration_minutes === "" ? null : Number(v.duration_minutes), sort_order: Number(v.sort_order) || 0,
      pass_percent: Number(v.pass_percent) || 0, drip_days: Number(v.drip_days) || 0,
    } as any }),
    onSuccess: (saved) => { const key = lq.curriculum(courseId).queryKey; const qcData = qc.getQueryData<any>(key); if (qcData) qc.setQueryData(key, { ...qcData, lessons: qcData.lessons.some((l: any) => l.id === saved.id) ? qcData.lessons.map((l: any) => l.id === saved.id ? saved : l) : [...qcData.lessons, saved] }); onSaved(); toast.success("Lesson saved"); onClose(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const set = (k: string, val: unknown) => setV((o) => ({ ...o, [k]: val }));
  const badVideo = v.lesson_type === "video" && v.video_url && !toEmbed(v.video_url);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{lesson.id ? "Edit lesson" : "New lesson"}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <div className="space-y-2"><Label>Title</Label><Input required maxLength={200} value={v.title} onChange={(e) => set("title", e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2"><Label>Section</Label>
              <Select value={v.section_id ?? "none"} onValueChange={(x) => set("section_id", x === "none" ? null : x)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">No section</SelectItem>{sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Type</Label>
              <Select value={v.lesson_type} onValueChange={(x) => set("lesson_type", x)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="video">Video</SelectItem><SelectItem value="text">Text / reading</SelectItem><SelectItem value="quiz">Quiz</SelectItem><SelectItem value="assignment">Assignment</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Order</Label><Input type="number" value={v.sort_order} onChange={(e) => set("sort_order", e.target.value)} /></div>
          </div>
          {v.lesson_type === "video" && (
            <div className="space-y-2"><Label>Video link</Label><Input placeholder="YouTube (unlisted) or Vimeo link" value={v.video_url} onChange={(e) => set("video_url", e.target.value)} />
              {badVideo && <p className="text-xs text-destructive">This link can't be played. Use a YouTube or Vimeo link.</p>}</div>
          )}
          <div className="space-y-2"><Label>Lesson notes (Markdown)</Label><Textarea rows={8} value={v.body} onChange={(e) => set("body", e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label>Resource link</Label><Input placeholder="https://…" value={v.attachment_url} onChange={(e) => set("attachment_url", e.target.value)} /></div>
            <div className="space-y-2"><Label>Duration (minutes)</Label><Input type="number" min={0} value={v.duration_minutes} onChange={(e) => set("duration_minutes", e.target.value)} /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {v.lesson_type === "quiz" && <div className="space-y-2"><Label>Pass mark (%)</Label><Input type="number" min={0} max={100} value={v.pass_percent} onChange={(e) => set("pass_percent", e.target.value)} /></div>}
            <div className="space-y-2"><Label>Unlock after (days from enrollment)</Label><Input type="number" min={0} value={v.drip_days} onChange={(e) => set("drip_days", e.target.value)} /></div>
          </div>
          {v.lesson_type === "quiz" && !lesson.id && <p className="text-xs text-muted-foreground">Save the lesson, then use “Questions” to add quiz questions.</p>}
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm"><Switch checked={v.is_preview} onCheckedChange={(x) => set("is_preview", x)} /><Eye className="h-4 w-4" />Free preview</label>
            <label className="flex items-center gap-2 text-sm"><Switch checked={v.is_published} onCheckedChange={(x) => set("is_published", x)} />Visible to students</label>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={m.isPending || !!badVideo}>{m.isPending ? "Saving…" : "Save lesson"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function QuestionsDialog({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const q = useQuery(learnq.questions(lesson.id));
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "questions", lesson.id] });
  const save = useServerFn(saveQuestion);
  const del = useServerFn(deleteQuestion);
  const blank = { question: "", options: ["", ""], correct_index: 0 };
  const [draft, setDraft] = useState<any>(blank);
  const m = useMutation({
    mutationFn: () => save({ data: { id: draft.id, lessonId: lesson.id, question: draft.question, options: draft.options.map((o: string) => o.trim()).filter(Boolean), correct_index: draft.correct_index, sort_order: draft.sort_order ?? ((q.data?.length ?? 0) + 1) * 10 } }),
    onSuccess: () => { toast.success("Question saved"); setDraft(blank); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const d = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: refresh });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>Quiz questions — {lesson.title}</DialogTitle></DialogHeader>
        <ol className="space-y-2 text-sm">
          {(q.data ?? []).map((x: any, i: number) => (
            <li key={x.id} className="flex items-start gap-2 rounded-md border border-border p-2">
              <span className="flex-1">{i + 1}. {x.question}<span className="block text-xs text-muted-foreground">Answer: {x.options[x.correct_index]}</span></span>
              <Button variant="ghost" size="icon" aria-label="Edit question" onClick={() => setDraft({ ...x })}><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" aria-label="Delete question" onClick={() => confirm("Delete question?") && d.mutate(x.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ol>
        <div className="space-y-3 rounded-lg border border-border p-3">
          <Label>{draft.id ? "Edit question" : "New question"}</Label>
          <Textarea rows={2} value={draft.question} onChange={(e) => setDraft({ ...draft, question: e.target.value })} placeholder="Question" />
          {draft.options.map((o: string, i: number) => (
            <label key={i} className="flex items-center gap-2 text-sm">
              <input type="radio" name="correct" checked={draft.correct_index === i} onChange={() => setDraft({ ...draft, correct_index: i })} className="accent-primary" aria-label="Correct answer" />
              <Input value={o} placeholder={`Option ${i + 1}`} onChange={(e) => { const opts = [...draft.options]; opts[i] = e.target.value; setDraft({ ...draft, options: opts }); }} />
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            {draft.options.length < 8 && <Button type="button" variant="outline" size="sm" onClick={() => setDraft({ ...draft, options: [...draft.options, ""] })}>Add option</Button>}
            <Button size="sm" disabled={!draft.question.trim() || draft.options.filter((o: string) => o.trim()).length < 2 || m.isPending} onClick={() => m.mutate()}>Save question</Button>
            {draft.id && <Button size="sm" variant="ghost" onClick={() => setDraft(blank)}>Cancel edit</Button>}
          </div>
          <p className="text-xs text-muted-foreground">Select the radio button next to the correct answer.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
