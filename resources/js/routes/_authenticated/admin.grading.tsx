import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { gradeSubmission, learnq } from "@/lib/learning.functions";

export const Route = createFileRoute("/_authenticated/admin/grading")({
  head: () => ({ meta: [{ title: "Grading — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage grading at Hatmee IT Academy." }, { property: "og:title", content: "Grading — Hatmee Admin" }, { property: "og:description", content: "Manage grading at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: GradingPage,
});

function GradingPage() {
  const [status, setStatus] = useState<"submitted" | "graded">("submitted");
  const q = useQuery(learnq.submissions(status));
  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Assignments</h1>
        <p className="text-sm text-muted-foreground">Review and grade student submissions. Mentors only see their assigned courses.</p>
      </div>
      <Select value={status} onValueChange={(v) => setStatus(v as any)}>
        <SelectTrigger className="max-w-xs"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="submitted">Waiting for review</SelectItem><SelectItem value="graded">Graded</SelectItem></SelectContent>
      </Select>
      {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {q.data?.length === 0 && <p className="text-sm text-muted-foreground">Nothing here.</p>}
      <div className="space-y-4">{(q.data ?? []).map((s) => <SubmissionCard key={s.id} s={s} />)}</div>
    </div>
  );
}

function SubmissionCard({ s }: { s: any }) {
  const [grade, setGrade] = useState<string>(s.grade?.toString() ?? "");
  const [feedback, setFeedback] = useState<string>(s.feedback ?? "");
  const qc = useQueryClient();
  const save = useServerFn(gradeSubmission);
  const m = useMutation({
    mutationFn: () => save({ data: { id: s.id, grade: Number(grade), feedback } }),
    onSuccess: () => { toast.success("Grade saved"); qc.invalidateQueries({ queryKey: ["admin", "submissions"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 font-medium">{s.student?.full_name} <span className="text-xs text-muted-foreground">· {s.student?.email ?? s.student?.phone}</span></p>
        <Badge variant={s.status === "graded" ? "default" : "secondary"}>{s.status === "graded" ? `Graded ${s.grade}` : "New"}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">{s.course?.title} → {s.lesson?.title} · {new Date(s.updated_at).toLocaleString()}</p>
      <p className="mt-3 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{s.body}</p>
      {s.link_url && <a href={s.link_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm text-primary underline">Open submitted link</a>}
      <div className="mt-3 grid gap-2 md:grid-cols-[120px_1fr_auto] md:items-start">
        <Input type="number" min={0} max={100} placeholder="Grade /100" value={grade} onChange={(e) => setGrade(e.target.value)} />
        <Textarea rows={2} placeholder="Feedback for the student" value={feedback} onChange={(e) => setFeedback(e.target.value)} />
        <Button disabled={grade === "" || m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Saving…" : "Save grade"}</Button>
      </div>
    </div>
  );
}
