import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createCoursePost, deleteCoursePost, listCoursePosts, mq } from "@/lib/membership.functions";

/** Course community board: enrolled students + the course's mentors/staff only (enforced server-side). */
export function CourseDiscussion({ courseId, canPost, lessonId, lessonTitle, embedded }: { courseId: string; canPost: boolean; lessonId?: string; lessonTitle?: string; embedded?: boolean }) {
  // "This lesson" shows questions asked on the current lesson; "Whole course" shows everything.
  const [scope, setScope] = useState<"lesson" | "course">(lessonId ? "lesson" : "course");
  const scopedLesson = scope === "lesson" ? lessonId : undefined;
  const q = useQuery({
    queryKey: ["me", "posts", courseId, scopedLesson ?? "all"],
    queryFn: () => listCoursePosts({ data: { courseId, ...(scopedLesson ? { lessonId: scopedLesson } : {}) } }),
    enabled: canPost,
  });
  const qc = useQueryClient();
  const post = useServerFn(createCoursePost);
  const del = useServerFn(deleteCoursePost);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["me", "posts", courseId] });
  void mq;
  const add = useMutation({
    mutationFn: (v: { parentId: string | null; body: string }) => post({ data: { courseId, ...v, ...(scopedLesson && !v.parentId ? { lessonId: scopedLesson } : {}) } }),
    onSuccess: (_r, v) => { refresh(); if (v.parentId) { setReply(""); setReplyTo(null); } else setBody(""); },
    onError: (e: Error) => toast.error(e.message),
  });
  const rm = useMutation({ mutationFn: (id: string) => del({ data: { id } }), onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
  if (!canPost) return null;
  const canDelete = (p: any) => p.user_id === q.data?.me || q.data?.canModerate;
  const Meta = ({ p }: { p: any }) => (
    <p className="text-xs text-muted-foreground">
      <b className="text-foreground">{p.author?.full_name ?? "Student"}</b>{p.is_staff && <span className="ml-1 rounded bg-primary px-1 text-primary-foreground">Mentor</span>} · {new Date(p.created_at).toLocaleDateString()}
      {scope === "course" && p.lesson_title && !p.parent_id && <span className="ml-1">· on “{p.lesson_title}”</span>}
      {canDelete(p) && <button className="ml-2 underline" onClick={() => confirm("Delete this post?") && rm.mutate(p.id)}>Delete</button>}
    </p>
  );
  return (
    <section className={embedded ? "" : "mx-auto mt-10 max-w-4xl border-t border-border p-4 md:p-6"}>
      {!embedded && <h2 className="flex items-center gap-2 text-lg font-bold"><MessagesSquare className="h-5 w-5 text-primary" />Course discussion</h2>}
      {lessonId && <div className="mt-2 flex gap-1 text-xs">{(["lesson", "course"] as const).map((s) => <button key={s} type="button" onClick={() => setScope(s)} className={`rounded-full px-3 py-1 ${scope === s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{s === "lesson" ? "This lesson" : "Whole course"}</button>)}</div>}
      <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (body.trim().length >= 2) add.mutate({ parentId: null, body }); }}>
        <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder={scope === "lesson" && lessonTitle ? `Ask a question about “${lessonTitle}”…` : "Ask a question or share something with your classmates…"} maxLength={3000} />
        <Button type="submit" size="sm" disabled={add.isPending || body.trim().length < 2}>Post</Button>
      </form>
      <div className="mt-6 space-y-4">
        {q.data?.threads.length === 0 && <p className="text-sm text-muted-foreground">No posts yet — start the conversation.</p>}
        {q.data?.threads.map((t: any) => (
          <div key={t.id} className="rounded-lg border border-border p-4">
            <Meta p={t} />
            <p className="mt-1 whitespace-pre-wrap text-sm">{t.body}</p>
            <div className="mt-3 space-y-3 border-l-2 border-border pl-3">
              {t.replies.map((r: any) => (
                <div key={r.id}><Meta p={r} /><p className="mt-1 whitespace-pre-wrap text-sm">{r.body}</p></div>
              ))}
              {replyTo === t.id ? (
                <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (reply.trim().length >= 2) add.mutate({ parentId: t.id, body: reply }); }}>
                  <Textarea rows={2} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={3000} autoFocus />
                  <div className="flex gap-2"><Button size="sm" type="submit" disabled={add.isPending}>Reply</Button><Button size="sm" variant="ghost" type="button" onClick={() => setReplyTo(null)}>Cancel</Button></div>
                </form>
              ) : <button className="text-xs font-medium text-primary" onClick={() => { setReplyTo(t.id); setReply(""); }}>Reply</button>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
