import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Loader2, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Markdown } from "@/components/site/Markdown";
import { pq } from "@/lib/public.functions";
import { toEmbed, type OutlineLesson } from "@/lib/lms-rules";
import { trackCustom } from "@/components/site/Tracking";

export function LessonPreviewDialog({ slug, lesson, onClose }: { slug: string; lesson: OutlineLesson; onClose: () => void }) {
  const preview = useQuery({ ...pq.lessonPreview(slug, lesson.id), enabled: lesson.is_preview });
  const embed = toEmbed(preview.data?.video_url);
  // A visitor opening a free video preview is a real play intent (iframe players can't report play).
  useEffect(() => {
    if (lesson.is_preview && lesson.lesson_type === "video" && embed)
      trackCustom("VideoPlay", { content_name: lesson.title, content_id: lesson.id, source: "lesson_preview" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, !!embed]);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className={lesson.is_preview ? "max-w-3xl p-4 sm:p-6" : "max-w-[400px] gap-0 overflow-hidden border-primary/20 p-0"}>
        {lesson.is_preview ? <DialogHeader className="pr-6">
          <DialogTitle className="break-words leading-snug">{lesson.title}</DialogTitle>
          <DialogDescription>Free lesson preview</DialogDescription>
        </DialogHeader> : <div className="px-6 pb-6 pt-7 sm:px-7">
          <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-primary/25 bg-primary-soft text-primary">
            <LockKeyhole className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <DialogHeader className="space-y-2 text-left sm:text-left">
            <DialogTitle className="pr-4 text-2xl font-semibold leading-tight">Unlock this lesson</DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">Continue learning with full course access.</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex items-start gap-3 border-y border-border py-4">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Selected lesson</p>
              <p className="break-words text-sm font-medium leading-relaxed">{lesson.title}</p>
            </div>
          </div>
        </div>}
        {!lesson.is_preview ? <>
          <div className="grid gap-2 border-t border-border bg-background/40 px-6 py-4 sm:px-7">
            <Button asChild className="h-11 w-full rounded-lg"><Link to="/checkout/$slug" params={{ slug }}>Enroll now<ArrowRight className="h-4 w-4" /></Link></Button>
            <Button variant="ghost" onClick={onClose} className="h-10 w-full rounded-lg text-muted-foreground">Back to curriculum</Button>
          </div>
        </> : preview.isPending ? <div role="status" className="flex aspect-video items-center justify-center gap-2 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Loading preview…</div>
          : preview.isError ? <div role="alert" className="space-y-3"><p className="text-sm text-muted-foreground">Could not load this preview.</p><Button variant="outline" onClick={() => preview.refetch()}>Try again</Button></div>
          : !preview.data ? <p role="status" className="text-sm text-muted-foreground">This preview is no longer available.</p>
          : <>
            {embed && <div className="aspect-video overflow-hidden rounded-lg bg-background">
              {embed.kind === "iframe"
                ? <iframe src={embed.src} title={preview.data.title} className="h-full w-full" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
                : <video src={embed.src} controls playsInline className="h-full w-full" />}
            </div>}
            {preview.data.body && <Markdown>{preview.data.body}</Markdown>}
            {!embed && !preview.data.body && <p className="text-sm text-muted-foreground">Preview content is not available yet.</p>}
            {!embed && preview.data.video_url && <p role="status" className="text-sm text-muted-foreground">This video link cannot be played here.</p>}
          </>}
      </DialogContent>
    </Dialog>
  );
}