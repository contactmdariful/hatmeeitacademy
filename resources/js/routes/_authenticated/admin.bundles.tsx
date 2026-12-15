import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Layers, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { MultiPick } from "@/components/admin/sales/MultiPick";
import { ImageField } from "@/components/admin/ImageField";
import { cq2, deleteBundle, saveBundle, type Bundle } from "@/lib/commerce.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/bundles")({
  head: () => seoHead({ title: "Course bundles", description: "Sell several courses together at one price.", path: "/admin/bundles", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cq2.adminBundles()),
  component: BundlesAdmin,
});

type Draft = Partial<Bundle> & { course_ids: string[] };

function BundlesAdmin() {
  const { data } = useSuspenseQuery(cq2.adminBundles());
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Draft | null>(null);
  const del = useMutation({ mutationFn: (id: string) => deleteBundle(id), onSuccess: (r) => { toast.success(r.archived ? "Bundle has sales, so it was archived instead" : "Bundle deleted"); void qc.invalidateQueries({ queryKey: ["admin", "bundles"] }); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Course bundles" description="Sell 2 or more courses together at one lower price. Buyers get every course in the bundle. Public page: /bundles" />
    <Section title={`${data.bundles.length} bundle${data.bundles.length === 1 ? "" : "s"}`} actions={<Button size="sm" onClick={() => setEdit({ course_ids: [], status: "draft", price: 0 })}><Plus className="h-4 w-4" />New bundle</Button>}>
      {data.bundles.length ? <div className="grid gap-3 sm:grid-cols-2">{data.bundles.map((b) => <div key={b.id} className="rounded-xl border border-border p-4">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-semibold">{b.title}</p><p className="text-xs text-muted-foreground">{b.courses.length} courses · worth {formatBdt(b.worth)} · {b.sales ?? 0} sold</p></div><Badge variant={b.status === "published" ? "default" : "secondary"}>{b.status}</Badge></div>
        <p className="mt-2 text-lg font-bold">{formatBdt(b.sale_price ?? b.price)}{b.sale_price !== null && <span className="ml-2 text-sm font-normal text-muted-foreground line-through">{formatBdt(b.price)}</span>}</p>
        <div className="mt-3 flex gap-1"><Button size="sm" variant="outline" onClick={() => setEdit({ ...b, course_ids: b.courses.map((c) => c.id) })}><Pencil className="h-4 w-4" />Edit</Button>{b.status === "published" && <Button size="sm" variant="ghost" asChild><Link to="/bundles/$slug" params={{ slug: b.slug }} target="_blank"><ExternalLink className="h-4 w-4" />View</Link></Button>}<Button size="sm" variant="ghost" aria-label="Delete" onClick={() => { if (confirm(`Delete bundle "${b.title}"?`)) del.mutate(b.id); }}><Trash2 className="h-4 w-4" /></Button></div>
      </div>)}</div> : <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground"><Layers className="h-8 w-8 text-primary" />No bundles yet. Example: “Facebook Ads + Landing Page” at a combined price.</div>}
    </Section>
    <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">{edit && <BundleForm draft={edit} courses={data.courses} onDone={() => setEdit(null)} />}</DialogContent>
    </Dialog>
  </div>;
}

function BundleForm({ draft, courses, onDone }: { draft: Draft; courses: { id: string; title: string; price: number }[]; onDone: () => void }) {
  const [v, setV] = useState<Draft>(draft);
  const qc = useQueryClient();
  const set = <K extends keyof Draft>(k: K, x: Draft[K]) => setV((p) => ({ ...p, [k]: x }));
  const worth = courses.filter((c) => v.course_ids.includes(c.id)).reduce((a, c) => a + c.price, 0);
  const m = useMutation({
    mutationFn: () => saveBundle(v),
    onSuccess: () => { toast.success("Bundle saved"); void qc.invalidateQueries({ queryKey: ["admin", "bundles"] }); void qc.invalidateQueries({ queryKey: ["public", "bundles"] }); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
    <DialogHeader><DialogTitle>{v.id ? "Edit bundle" : "New bundle"}</DialogTitle></DialogHeader>
    <div className="space-y-1"><Label htmlFor="b-title">Title</Label><Input id="b-title" required value={v.title ?? ""} onChange={(e) => set("title", e.target.value)} /></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1"><Label htmlFor="b-slug">Web address</Label><Input id="b-slug" value={v.slug ?? ""} onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="auto from title" /></div>
      <div className="space-y-1"><Label htmlFor="b-status">Status</Label><select id="b-status" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={v.status} onChange={(e) => set("status", e.target.value as Bundle["status"])}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
    </div>
    <div className="space-y-1"><Label htmlFor="b-sub">Short summary</Label><Input id="b-sub" value={v.subtitle ?? ""} onChange={(e) => set("subtitle", e.target.value)} /></div>
    <MultiPick label="Courses in this bundle" items={courses.map((c) => ({ id: c.id, title: c.title, hint: formatBdt(c.price) }))} value={v.course_ids} onChange={(x) => set("course_ids", x)} />
    <p className="text-xs text-muted-foreground">Bought separately: {formatBdt(worth)}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-1"><Label htmlFor="b-price">Price ৳</Label><Input id="b-price" type="number" min={1} required value={v.price || ""} onChange={(e) => set("price", Number(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor="b-sale">Sale price ৳</Label><Input id="b-sale" type="number" min={1} value={v.sale_price ?? ""} onChange={(e) => set("sale_price", e.target.value === "" ? null : Number(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor="b-days">Access days</Label><Input id="b-days" type="number" min={1} placeholder="Lifetime" value={v.access_days ?? ""} onChange={(e) => set("access_days", e.target.value === "" ? null : Number(e.target.value))} /></div>
    </div>
    <div className="space-y-1"><Label>Cover image (optional)</Label><ImageField id="b-cover" value={v.cover_url ?? ""} onChange={(x) => set("cover_url", x)} /></div>
    <div className="space-y-1"><Label htmlFor="b-desc">Description (Markdown)</Label><Textarea id="b-desc" rows={5} value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} /></div>
    <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button><Button type="submit" disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Save bundle</Button></div>
  </form>;
}
