import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { MultiPick } from "@/components/admin/sales/MultiPick";
import { cq2, deleteCoupon, saveCoupon, type Coupon } from "@/lib/commerce.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/coupons")({
  head: () => seoHead({ title: "Coupons", description: "Discount codes for courses and bundles.", path: "/admin/coupons", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cq2.adminCoupons()),
  component: CouponsPage,
});

type Draft = Partial<Coupon> & { starts_local?: string; ends_local?: string };
/** Server time (UTC "Y-m-d H:i:s") → value for <input type="datetime-local"> in the admin's own time zone. */
const toLocal = (s: string | null | undefined) => {
  if (!s) return "";
  const d = new Date(s.replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? "" : "Z"));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const blank: Draft = { code: "", type: "percent", value: 10, applies_to: "all", course_ids: [], bundle_ids: [], per_user_limit: 1, is_active: true };

function status(c: Coupon) {
  const now = Date.now();
  if (!c.is_active) return ["Off", "secondary"] as const;
  if (c.ends_at && new Date(c.ends_at.replace(" ", "T") + "Z").getTime() < now) return ["Expired", "secondary"] as const;
  if (c.max_uses !== null && c.used_count >= c.max_uses) return ["Used up", "secondary"] as const;
  if (c.starts_at && new Date(c.starts_at.replace(" ", "T") + "Z").getTime() > now) return ["Scheduled", "outline"] as const;
  return ["Active", "default"] as const;
}

function CouponsPage() {
  const { data } = useSuspenseQuery(cq2.adminCoupons());
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Draft | null>(null);
  const del = useMutation({ mutationFn: (id: string) => deleteCoupon(id), onSuccess: (r) => { toast.success(r.deactivated ? "Coupon was used before, so it was turned off instead" : "Coupon deleted"); void qc.invalidateQueries({ queryKey: ["admin", "coupons"] }); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="max-w-[1440px] space-y-5">
    <SettingsHeader title="Coupons" description="Discount codes students type at checkout. Limit by course, dates, total uses and uses per student." />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[["k-or", "Total coupons", String(data.coupons.length)], ["k-gr", "Active now", String(data.coupons.filter((c) => status(c)[0] === "Active").length)], ["k-bl", "Times used", String(data.coupons.reduce((a, c) => a + c.used_count, 0))], ["k-pu", "Saved by students", formatBdt(data.coupons.reduce((a, c) => a + Number(c.total_discount || 0), 0))]].map(([k, l, v]) => <div key={l} className={`v5-kpi ${k} p-4`}><p className="text-xs font-bold text-muted-foreground">{l}</p><p className="mt-1 text-2xl font-extrabold">{v}</p></div>)}</div>
    <Section title={`${data.coupons.length} coupon${data.coupons.length === 1 ? "" : "s"}`} actions={<Button size="sm" onClick={() => setEdit({ ...blank })}><Plus className="h-4 w-4" />New coupon</Button>}>
      {data.coupons.length ? <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2">Code</th><th>Discount</th><th>Applies to</th><th>Used</th><th>Saved students</th><th>Status</th><th /></tr></thead>
        <tbody className="divide-y divide-border">{data.coupons.map((c) => { const [label, variant] = status(c); return <tr key={c.id}>
          <td className="py-2.5"><span className="font-mono font-semibold">{c.code}</span>{c.description && <p className="text-xs text-muted-foreground">{c.description}</p>}</td>
          <td>{c.type === "percent" ? `${c.value}%` : formatBdt(c.value)}{c.max_discount ? <span className="text-xs text-muted-foreground"> (max {formatBdt(c.max_discount)})</span> : null}</td>
          <td className="text-xs">{c.applies_to === "all" ? "Everything" : c.applies_to === "courses" ? `${c.course_ids.length} course(s)` : c.bundle_ids.length ? `${c.bundle_ids.length} bundle(s)` : "All bundles"}</td>
          <td>{c.used_count}{c.max_uses !== null ? ` / ${c.max_uses}` : ""}</td>
          <td>{formatBdt(c.total_discount)}</td>
          <td><Badge variant={variant}>{label}</Badge></td>
          <td className="whitespace-nowrap text-right"><Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEdit({ ...c, starts_local: toLocal(c.starts_at), ends_local: toLocal(c.ends_at) })}><Pencil className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label="Delete" onClick={() => { if (confirm(`Delete coupon ${c.code}?`)) del.mutate(c.id); }}><Trash2 className="h-4 w-4" /></Button></td>
        </tr>; })}</tbody></table></div> : <p className="text-sm text-muted-foreground">No coupons yet. Create one for a launch offer, a Facebook campaign or a student referral.</p>}
    </Section>
    <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">{edit && <CouponForm draft={edit} courses={data.courses} bundles={data.bundles} onDone={() => setEdit(null)} />}</DialogContent>
    </Dialog>
  </div>;
}

function CouponForm({ draft, courses, bundles, onDone }: { draft: Draft; courses: { id: string; title: string }[]; bundles: { id: string; title: string }[]; onDone: () => void }) {
  const [v, setV] = useState<Draft>(draft);
  const qc = useQueryClient();
  const set = <K extends keyof Draft>(k: K, x: Draft[K]) => setV((p) => ({ ...p, [k]: x }));
  const num = (x: string) => (x === "" ? null : Number(x));
  const m = useMutation({
    mutationFn: () => saveCoupon({ ...v, starts_at: v.starts_local ? new Date(v.starts_local).toISOString() : null, ends_at: v.ends_local ? new Date(v.ends_local).toISOString() : null }),
    onSuccess: () => { toast.success("Coupon saved"); void qc.invalidateQueries({ queryKey: ["admin", "coupons"] }); onDone(); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
    <DialogHeader><DialogTitle>{v.id ? "Edit coupon" : "New coupon"}</DialogTitle></DialogHeader>
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1"><Label htmlFor="cp-code">Code</Label><Input id="cp-code" required value={v.code ?? ""} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} className="font-mono uppercase" placeholder="EID30" /></div>
      <div className="space-y-1"><Label htmlFor="cp-desc">Note (only you see this)</Label><Input id="cp-desc" value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} placeholder="Eid campaign" /></div>
      <div className="space-y-1"><Label htmlFor="cp-type">Discount type</Label><select id="cp-type" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={v.type} onChange={(e) => set("type", e.target.value as Coupon["type"])}><option value="percent">Percent (%)</option><option value="fixed">Fixed amount (৳)</option></select></div>
      <div className="space-y-1"><Label htmlFor="cp-val">{v.type === "percent" ? "Percent off" : "Taka off"}</Label><Input id="cp-val" type="number" min={1} max={v.type === "percent" ? 100 : undefined} required value={v.value ?? ""} onChange={(e) => set("value", Number(e.target.value))} /></div>
      {v.type === "percent" && <div className="space-y-1"><Label htmlFor="cp-max">Maximum discount ৳ (optional)</Label><Input id="cp-max" type="number" min={0} value={v.max_discount ?? ""} onChange={(e) => set("max_discount", num(e.target.value))} /></div>}
      <div className="space-y-1"><Label htmlFor="cp-min">Minimum price ৳ (optional)</Label><Input id="cp-min" type="number" min={0} value={v.min_amount ?? ""} onChange={(e) => set("min_amount", num(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor="cp-uses">Total uses (empty = unlimited)</Label><Input id="cp-uses" type="number" min={1} value={v.max_uses ?? ""} onChange={(e) => set("max_uses", num(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor="cp-per">Uses per student (0 = unlimited)</Label><Input id="cp-per" type="number" min={0} value={v.per_user_limit ?? 1} onChange={(e) => set("per_user_limit", Number(e.target.value))} /></div>
      <div className="space-y-1"><Label htmlFor="cp-start">Starts (optional)</Label><Input id="cp-start" type="datetime-local" value={v.starts_local ?? ""} onChange={(e) => set("starts_local", e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor="cp-end">Ends (optional)</Label><Input id="cp-end" type="datetime-local" value={v.ends_local ?? ""} onChange={(e) => set("ends_local", e.target.value)} /></div>
    </div>
    <div className="space-y-1"><Label htmlFor="cp-applies">Works on</Label><select id="cp-applies" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={v.applies_to} onChange={(e) => set("applies_to", e.target.value as Coupon["applies_to"])}><option value="all">All courses and bundles</option><option value="courses">Only selected courses</option><option value="bundles">Only bundles</option></select></div>
    {v.applies_to === "courses" && <MultiPick label="Courses" items={courses} value={v.course_ids ?? []} onChange={(x) => set("course_ids", x)} />}
    {v.applies_to === "bundles" && bundles.length > 0 && <MultiPick label="Bundles (none selected = all bundles)" items={bundles} value={v.bundle_ids ?? []} onChange={(x) => set("bundle_ids", x)} />}
    <label className="flex items-center gap-2 text-sm"><Switch checked={!!v.is_active} onCheckedChange={(x) => set("is_active", x)} />Active</label>
    <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button><Button type="submit" disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Save coupon</Button></div>
  </form>;
}
