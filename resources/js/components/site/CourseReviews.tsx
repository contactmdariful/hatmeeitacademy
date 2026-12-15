import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/hooks/use-session";
import { lq } from "@/lib/lms.functions";
import { cq2, submitReview } from "@/lib/commerce.functions";

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return <span className="inline-flex" aria-label={`${value} out of 5`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} style={{ width: size, height: size }} className={i <= Math.round(value) ? "fill-primary text-primary" : "text-muted-foreground/40"} />)}</span>;
}

/** Rating summary + published reviews; enrolled students can write or edit theirs. */
export function CourseReviews({ courseId }: { courseId: string }) {
  const q = useQuery(cq2.reviews(courseId));
  const { session } = useSession();
  const access = useQuery({ ...lq.access(courseId), enabled: !!session });
  const d = q.data;
  if (!d) return null;
  const canReview = !!session && !!access.data?.enrolled;
  if (!d.count && !canReview) return null;
  return (
    <section id="reviews" className="scroll-mt-32 pt-12">
      <h2 className="text-2xl font-bold">Student reviews</h2>
      {d.count > 0 && (
        <div className="mt-4 grid gap-6 rounded-2xl border border-border bg-card p-5 sm:grid-cols-[160px_1fr]">
          <div className="text-center sm:text-left"><p className="text-4xl font-bold">{d.average?.toFixed(1)}</p><Stars value={d.average ?? 0} /><p className="mt-1 text-xs text-muted-foreground">{d.count} review{d.count === 1 ? "" : "s"}</p></div>
          <div className="space-y-1.5">{[5, 4, 3, 2, 1].map((r) => { const n = d.distribution[r] ?? 0; return <div key={r} className="flex items-center gap-2 text-xs"><span className="w-3">{r}</span><Star className="h-3 w-3 text-primary" /><div className="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${d.count ? (n / d.count) * 100 : 0}%` }} /></div><span className="w-6 text-right text-muted-foreground">{n}</span></div>; })}</div>
        </div>
      )}
      {canReview && <ReviewForm courseId={courseId} />}
      <ul className="mt-4 space-y-3">
        {d.reviews.map((r) => (
          <li key={r.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2"><p className="font-semibold">{r.name}</p><Stars value={r.rating} size={14} /></div>
            {r.body && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{r.body}</p>}
            {r.reply && <div className="mt-3 rounded-xl border-l-2 border-primary bg-primary/5 p-3 text-sm"><p className="text-xs font-semibold text-primary">Reply from Hatmee IT Academy</p><p className="mt-1 whitespace-pre-line">{r.reply}</p></div>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewForm({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const mine = useQuery(cq2.myReview(courseId));
  const [rating, setRating] = useState<number | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const r = rating ?? mine.data?.rating ?? 0;
  const b = body ?? mine.data?.body ?? "";
  const m = useMutation({
    mutationFn: () => submitReview({ courseId, rating: r, body: b }),
    onSuccess: (x) => { toast.success(x.status === "published" ? "Thanks! Your review is live." : "Thanks! Your review will appear after a quick check."); void qc.invalidateQueries({ queryKey: ["me", "review", courseId] }); void qc.invalidateQueries({ queryKey: ["public", "course-reviews", courseId] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (mine.isLoading) return null;
  return (
    <form className="mt-4 space-y-3 rounded-2xl border border-primary/30 bg-primary/5 p-4" onSubmit={(e) => { e.preventDefault(); if (r < 1) return void toast.error("Choose a star rating."); m.mutate(); }}>
      <p className="text-sm font-semibold">{mine.data ? "Your review" : "Rate this course"}{mine.data?.status === "pending" && <span className="ml-2 text-xs font-normal text-muted-foreground">(waiting for approval)</span>}</p>
      <div className="flex gap-1" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" role="radio" aria-checked={r === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => setRating(i)}><Star className={`h-7 w-7 ${i <= r ? "fill-primary text-primary" : "text-muted-foreground/50"}`} /></button>)}</div>
      <Textarea placeholder="What did you like? What could be better? (optional)" maxLength={2000} value={b} onChange={(e) => setBody(e.target.value)} rows={3} />
      <Button type="submit" size="sm" disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}{mine.data ? "Update review" : "Submit review"}</Button>
    </form>
  );
}
