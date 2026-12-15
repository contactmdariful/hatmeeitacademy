import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, EyeOff, Loader2, Trash2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { Stars } from "@/components/site/CourseReviews";
import { cq2, moderateReview, type AdminReview } from "@/lib/commerce.functions";

export const Route = createFileRoute("/_authenticated/admin/reviews")({
  head: () => seoHead({ title: "Course reviews", description: "Approve, hide and reply to student reviews.", path: "/admin/reviews", noindex: true }),
  component: ReviewsAdmin,
});

const TABS = ["pending", "published", "hidden", "all"] as const;

function ReviewsAdmin() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const q = useQuery(cq2.adminReviews(tab));
  const qc = useQueryClient();
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin", "reviews"] }); void qc.invalidateQueries({ queryKey: ["public", "course-reviews"] }); };
  const auto = useMutation({ mutationFn: (value: boolean) => moderateReview({ setting: "auto_publish", value }), onSuccess: () => { toast.success("Saved"); refresh(); } });
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Course reviews" description="Enrolled students can rate courses from 1 to 5 stars. Approve reviews to show them on the course page, and reply publicly." />
    <Section title="Approval" description="When on, 4★ and 5★ reviews appear immediately; lower ratings still wait for you.">
      <label className="flex items-center gap-2 text-sm"><Switch checked={!!q.data?.auto_publish} disabled={!q.data || auto.isPending} onCheckedChange={(v) => auto.mutate(v)} />Publish 4★–5★ reviews automatically</label>
    </Section>
    <div className="flex flex-wrap gap-2">{TABS.map((t) => <Button key={t} size="sm" variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)} className="capitalize">{t}{t !== "all" && q.data ? ` (${q.data.counts[t]})` : ""}</Button>)}</div>
    {q.isLoading ? <Loader2 className="animate-spin" /> : q.data?.reviews.length ? <div className="space-y-3">{q.data.reviews.map((r) => <ReviewRow key={r.id} r={r} onChange={refresh} />)}</div> : <p className="text-sm text-muted-foreground">No reviews here.</p>}
  </div>;
}

function ReviewRow({ r, onChange }: { r: AdminReview; onChange: () => void }) {
  const [reply, setReply] = useState(r.reply ?? "");
  const m = useMutation({ mutationFn: (d: { status?: string; reply?: string; delete?: boolean }) => moderateReview({ id: r.id, ...d }), onSuccess: () => { toast.success("Saved"); onChange(); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="admin-card space-y-3 p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><p className="font-semibold">{r.full_name} <span className="text-xs font-normal text-muted-foreground">{r.email}</span></p><p className="text-xs text-muted-foreground">{r.course_title} · {new Date(r.created_at.replace(" ", "T") + "Z").toLocaleDateString()}</p></div>
      <div className="flex items-center gap-2"><Stars value={r.rating} /><span className="text-xs capitalize text-muted-foreground">{r.status}</span></div>
    </div>
    {r.body ? <p className="whitespace-pre-line text-sm">{r.body}</p> : <p className="text-sm italic text-muted-foreground">No written comment.</p>}
    <Textarea rows={2} placeholder="Public reply (optional)" value={reply} onChange={(e) => setReply(e.target.value)} />
    <div className="flex flex-wrap gap-2">
      {r.status !== "published" && <Button size="sm" onClick={() => m.mutate({ status: "published", reply })}><Check className="h-4 w-4" />Approve{reply.trim() ? " & reply" : ""}</Button>}
      {r.status === "published" && reply !== (r.reply ?? "") && <Button size="sm" onClick={() => m.mutate({ reply })}>Save reply</Button>}
      {r.status !== "hidden" && <Button size="sm" variant="outline" onClick={() => m.mutate({ status: "hidden" })}><EyeOff className="h-4 w-4" />Hide</Button>}
      <Button size="sm" variant="ghost" onClick={() => { if (confirm("Delete this review permanently?")) m.mutate({ delete: true }); }}><Trash2 className="h-4 w-4" />Delete</Button>
    </div>
  </div>;
}
