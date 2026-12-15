import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImageField } from "@/components/admin/ImageField";
import { adminHomeSections, saveHomeSection } from "@/lib/cms.functions";
import { HOME_ICONS, type HomeSectionInput } from "@/lib/home-rules";

const homeQ = () => queryOptions({ queryKey: ["admin", "home"], queryFn: () => adminHomeSections() });

export const Route = createFileRoute("/_authenticated/admin/homepage")({
  head: () => ({ meta: [{ title: "Homepage — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage homepage at Hatmee IT Academy." }, { property: "og:title", content: "Homepage — Hatmee Admin" }, { property: "og:description", content: "Manage homepage at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(homeQ()),
  component: HomepageAdmin,
});

// Which fields each section actually uses, so editors only see what matters.
const USES: Record<string, string[]> = {
  hero: ["eyebrow", "heading", "body", "footnote", "image", "cta", "cta2", "items"],
  benefits: ["heading", "subheading", "items"],
  featured_courses: ["heading", "subheading", "cta"],
  categories: ["heading", "subheading", "cta", "items"],
  challenges: ["eyebrow", "heading", "body", "cta", "items"],
  why: ["eyebrow", "heading", "subheading", "items"],
  how: ["eyebrow", "heading", "cta", "items"],
  video_stories: ["heading", "subheading", "body", "cta"],
  reviews: ["heading", "subheading", "cta"],
  about: ["eyebrow", "heading", "body", "footnote", "image", "cta"],
  membership: ["eyebrow", "heading", "body", "cta", "cta2", "items"],
  resources: ["heading", "subheading", "footnote", "cta", "cta2"],
  final_cta: ["heading", "body", "footnote", "image", "cta", "cta2"],
  footer: ["body", "items"],
};
const NOTES: Record<string, string> = {
  hero: "Cards float around the picture (first 4 shown). Leave the picture empty to use the default 3D character.",
  featured_courses: "Shows pinned published courses in numbered order, then recently published courses, up to six. Manage pins under Courses.",
  categories: "Shows your real course categories when they exist; these cards are the fallback and supply icons.",
  video_stories: "Hidden until at least one published video story exists (Reviews & stories).",
  reviews: "Hidden until at least one published written review exists (Reviews & stories).",
  resources: "Shows the latest 3 blog posts and published FAQs. The closing line is the FAQ heading.",
  footer: "Text is the brand description. Card titles name the three link columns; links are edited under Navigation.",
  about: "Closing line is the mission statement (shown when no picture is set).",
};

function HomepageAdmin() {
  const { data } = useSuspenseQuery(homeQ());
  const [open, setOpen] = useState<string | null>(data[0]?.key ?? null);
  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Homepage</h1>
          <p className="text-sm text-muted-foreground">Every section, text, picture and button. Write in Bangla, English or both. Wrap words in **double stars** to colour them orange.</p>
        </div>
        <Button asChild variant="outline" size="sm"><a href="/" target="_blank" rel="noreferrer"><ExternalLink className="mr-1 h-4 w-4" />View site</a></Button>
      </div>
      <div className="space-y-3">
        {data.map((s: any) => <SectionEditor key={s.key} row={s} open={open === s.key} onToggle={() => setOpen(open === s.key ? null : s.key)} />)}
      </div>
      <p className="text-xs text-muted-foreground">Reviews and video stories: <Link to="/admin/content/$resource" params={{ resource: "testimonials" }} className="text-primary underline">Reviews & stories</Link>. Footer links: <Link to="/admin/content/$resource" params={{ resource: "nav_items" }} className="text-primary underline">Navigation</Link>.</p>
    </div>
  );
}

function toForm(r: any): HomeSectionInput {
  return {
    key: r.key, is_enabled: r.is_enabled, sort_order: r.sort_order, eyebrow: r.eyebrow, heading: r.heading, subheading: r.subheading,
    body: r.body, footnote: r.footnote, image_url: r.image_url, cta_label: r.cta_label, cta_url: r.cta_url, cta2_label: r.cta2_label, cta2_url: r.cta2_url,
    items: (r.items ?? []).map((i: any) => ({ title: i.title ?? "", text: i.text ?? "", icon: i.icon, url: i.url ?? "" })),
  };
}

function SectionEditor({ row, open, onToggle }: { row: any; open: boolean; onToggle: () => void }) {
  const [f, setF] = useState<HomeSectionInput>(toForm(row));
  useEffect(() => setF(toForm(row)), [row]);
  const qc = useQueryClient();
  const save = useServerFn(saveHomeSection);
  const m = useMutation({
    mutationFn: (v: HomeSectionInput) => save({ data: v }),
    onSuccess: () => { toast.success("Saved — live on the homepage"); qc.invalidateQueries({ queryKey: ["admin", "home"] }); qc.invalidateQueries({ queryKey: ["public"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const uses = USES[row.key] ?? Object.values(USES).flat();
  const set = (k: keyof HomeSectionInput, v: any) => setF({ ...f, [k]: v });
  const setItem = (i: number, k: string, v: string) => set("items", f.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  const move = (i: number, d: number) => { const a = [...f.items]; const [x] = a.splice(i, 1); a.splice(i + d, 0, x!); set("items", a); };

  return (
    <Card>
      <CardHeader className="cursor-pointer py-4" onClick={onToggle}>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">{row.label}{!f.is_enabled && <Badge variant="outline">Hidden</Badge>}</CardTitle>
          <span className="text-xs text-muted-foreground">Order {f.sort_order}</span>
        </div>
      </CardHeader>
      {open && (
        <CardContent className="space-y-4">
          {NOTES[row.key] && <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">{NOTES[row.key]}</p>}
          <div className="flex flex-wrap items-center gap-6">
            {row.key !== "footer" && <label className="flex items-center gap-2 text-sm"><Switch checked={f.is_enabled} onCheckedChange={(v) => set("is_enabled", v)} />Show on homepage</label>}
            <div className="flex items-center gap-2"><Label>Order</Label><Input type="number" className="w-20" value={f.sort_order} onChange={(e) => set("sort_order", Number(e.target.value) || 0)} /></div>
          </div>
          {uses.includes("eyebrow") && <Field label="Small label above heading"><Input value={f.eyebrow} onChange={(e) => set("eyebrow", e.target.value)} /></Field>}
          {uses.includes("heading") && <Field label="Heading"><Input value={f.heading} onChange={(e) => set("heading", e.target.value)} /></Field>}
          {uses.includes("subheading") && <Field label="Supporting text"><Textarea rows={2} value={f.subheading} onChange={(e) => set("subheading", e.target.value)} /></Field>}
          {uses.includes("body") && <Field label="Text"><Textarea rows={5} value={f.body} onChange={(e) => set("body", e.target.value)} /></Field>}
          {uses.includes("footnote") && <Field label="Closing line"><Input value={f.footnote} onChange={(e) => set("footnote", e.target.value)} /></Field>}
          {uses.includes("image") && <Field label="Picture"><ImageField id={`img-${row.key}`} value={f.image_url ?? ""} onChange={(v) => set("image_url", v || null)} /></Field>}
          {uses.includes("cta") && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Main button text"><Input value={f.cta_label} onChange={(e) => set("cta_label", e.target.value)} /></Field>
              <Field label="Main button link"><Input placeholder="/courses" value={f.cta_url} onChange={(e) => set("cta_url", e.target.value)} /></Field>
            </div>
          )}
          {uses.includes("cta2") && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Second button text"><Input value={f.cta2_label} onChange={(e) => set("cta2_label", e.target.value)} /></Field>
              <Field label="Second button link"><Input value={f.cta2_url} onChange={(e) => set("cta2_url", e.target.value)} /></Field>
            </div>
          )}
          {uses.includes("items") && (
            <div className="space-y-3">
              <Label>Cards</Label>
              {f.items.map((it, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-border p-3">
                  <div className="flex flex-wrap gap-2">
                    <Input className="min-w-40 flex-1" placeholder="Title" value={it.title} onChange={(e) => setItem(i, "title", e.target.value)} />
                    {row.key !== "footer" && row.key !== "how" && (
                      <Select value={it.icon || "none"} onValueChange={(v) => setItem(i, "icon", v === "none" ? "" : v)}>
                        <SelectTrigger className="w-36"><SelectValue placeholder="Icon" /></SelectTrigger>
                        <SelectContent><SelectItem value="none">No icon</SelectItem>{HOME_ICONS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
                      </Select>
                    )}
                    <Button type="button" size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
                    <Button type="button" size="icon" variant="ghost" disabled={i === f.items.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
                    <Button type="button" size="icon" variant="ghost" onClick={() => set("items", f.items.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  {row.key !== "footer" && <Textarea rows={2} placeholder="Text" value={it.text} onChange={(e) => setItem(i, "text", e.target.value)} />}
                  {row.key === "categories" && <Input placeholder="Link (optional)" value={it.url} onChange={(e) => setItem(i, "url", e.target.value)} />}
                </div>
              ))}
              {f.items.length < 12 && <Button type="button" variant="outline" size="sm" onClick={() => set("items", [...f.items, { title: "", text: "", url: "" }])}><Plus className="mr-1 h-4 w-4" />Add card</Button>}
            </div>
          )}
          <div className="flex gap-2 pt-2">
            <Button onClick={() => m.mutate(f)} disabled={m.isPending}>{m.isPending ? "Saving…" : "Save section"}</Button>
            <Button variant="ghost" onClick={() => setF(toForm(row))}>Discard changes</Button>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}</div>;
}
