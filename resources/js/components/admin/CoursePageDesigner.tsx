import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ChevronDown, Copy, ExternalLink, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ImageField } from "./ImageField";
import { resourceQuery, type Row } from "./ResourceManager";
import { ICONS, SECTION_TYPES, newId, newSection, saveCoursePage, starterDesign, type PageDesign, type PageItem, type PageSection, type SectionType } from "@/lib/course-page";

const selectCls = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

function Items({ items, onChange, spec }: { items: PageItem[]; onChange: (v: PageItem[]) => void; spec: { title: string; text?: string; icon?: boolean } }) {
  const set = (i: number, p: Partial<PageItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="space-y-3">
      {items.map((x, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-border bg-background/50 p-3">
          <div className="flex gap-2">
            {spec.icon && (
              <select aria-label="Icon" className={`${selectCls} !w-28 shrink-0`} value={x.icon} onChange={(e) => set(i, { icon: e.target.value })}>
                {Object.keys(ICONS).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            )}
            <Input aria-label={spec.title} placeholder={spec.title} value={x.title} onChange={(e) => set(i, { title: e.target.value })} />
            <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><X /></Button>
          </div>
          {spec.text && <Textarea aria-label={spec.text} placeholder={spec.text} rows={2} value={x.text} onChange={(e) => set(i, { text: e.target.value })} />}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, { icon: "check", title: "", text: "" }])}><Plus />আরেকটা যোগ করুন</Button>
    </div>
  );
}

/** Course → Page Design: arrange and edit the sections of the public course details page. */
export function CoursePageDesigner({ row }: { row: Row }) {
  const qc = useQueryClient();
  const [d, setD] = useState<PageDesign>(() => (row["page_sections"] as PageDesign | null) ?? starterDesign());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<SectionType>("cards");
  const courses = useQuery(resourceQuery("courses"));
  const others = (courses.data ?? []).filter((r) => r.id !== row.id && r["page_sections"]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: PageDesign) => { setD(next); setDirty(true); };
  const hero = (p: Partial<PageDesign["hero"]>) => change({ ...d, hero: { ...d.hero, ...p } });
  const patch = (id: string, p: Partial<PageSection>) => change({ ...d, sections: d.sections.map((s) => (s.id === id ? { ...s, ...p } : s)) });
  const move = (i: number, by: number) => { const a = [...d.sections]; [a[i], a[i + by]] = [a[i + by]!, a[i]!]; change({ ...d, sections: a }); };

  async function save() {
    setBusy(true);
    try {
      const saved = await saveCoursePage(row.id, d);
      qc.setQueryData<Row[]>(["admin", "res", "courses"], (rows) => rows?.map((r) => (r.id === row.id ? { ...r, page_sections: saved } : r)));
      void qc.invalidateQueries({ queryKey: ["course"] });
      setDirty(false);
      toast.success("Page saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally { setBusy(false); }
  }

  const box = "rounded-2xl border border-border bg-card";
  return (
    <div className="mx-auto max-w-3xl space-y-5 py-6">
      <div className={`${box} flex items-center justify-between gap-4 p-4`}>
        <div><p className="font-semibold">এই design website-এ দেখাও</p><p className="text-sm text-muted-foreground">বন্ধ থাকলে course page আগের মতো দেখাবে।</p></div>
        <Switch aria-label="এই design website-এ দেখাও" checked={d.enabled} onCheckedChange={(v) => change({ ...d, enabled: v })} />
      </div>
      <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm">Price, offer শেষের তারিখ (countdown), cover ছবি আর intro video বদলাতে উপরের <b>Course info</b> tab-এ যান।</p>

      <div className={`${box} space-y-4 p-4`}>
        <p className="font-semibold">উপরের অংশ (Hero)</p>
        <div className="space-y-1.5"><Label htmlFor="pd-headline">বড় headline (ফাঁকা থাকলে course-এর নাম)</Label><Input id="pd-headline" value={d.hero.headline} onChange={(e) => hero({ headline: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="pd-sub">Headline-এর নিচের লেখা</Label><Textarea id="pd-sub" rows={3} value={d.hero.subheadline} onChange={(e) => hero({ subheadline: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="pd-cta">Button-এর লেখা</Label><Input id="pd-cta" value={d.hero.cta} onChange={(e) => hero({ cta: e.target.value })} /></div>
        <div className="space-y-1.5"><Label>Video-র নিচের ৩টা তথ্য</Label><Items items={d.hero.stats} onChange={(stats) => hero({ stats })} spec={{ title: "যেমন: ১৬টি", text: "যেমন: Live class", icon: true }} /></div>
        <div className="space-y-1.5"><Label>Price card-এ "যা পাচ্ছেন"</Label><Items items={d.hero.includes} onChange={(includes) => hero({ includes })} spec={{ title: "লাইন", icon: true }} /></div>
      </div>

      <p className="pt-2 font-semibold">Section-গুলো</p>
      {d.sections.map((s, i) => {
        const f = SECTION_TYPES[s.type].fields;
        const isOpen = open === s.id;
        return (
          <div key={s.id} data-section className={`${box} ${s.enabled ? "" : "opacity-60"}`}>
            <div className="flex items-center gap-1 p-2 pl-3">
              <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : s.id)}>
                <ChevronDown className={`h-4 w-4 shrink-0 text-primary transition-transform ${isOpen ? "rotate-180" : ""}`} />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.title || "(নাম ছাড়া section)"}</span><span className="block truncate text-xs text-muted-foreground">{SECTION_TYPES[s.type].label}</span></span>
              </button>
              <Button type="button" variant="ghost" size="icon" aria-label="উপরে নাও" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label="নিচে নাও" disabled={i === d.sections.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              <Switch aria-label="Section দেখাও" checked={s.enabled} onCheckedChange={(v) => patch(s.id, { enabled: v })} />
            </div>
            {isOpen && (
              <div className="space-y-4 border-t border-border p-4">
                <div className="space-y-1.5"><Label>Section-এর title</Label><Input aria-label="Section-এর title" value={s.title} onChange={(e) => patch(s.id, { title: e.target.value })} /></div>
                {f.subtitle && <div className="space-y-1.5"><Label>{f.subtitle}</Label><Textarea aria-label={f.subtitle} rows={2} value={s.subtitle} onChange={(e) => patch(s.id, { subtitle: e.target.value })} /></div>}
                {f.image && <div className="space-y-1.5"><Label>{f.image}</Label><ImageField id={`img-${s.id}`} value={s.image} onChange={(image) => patch(s.id, { image })} /></div>}
                {f.item && <Items items={s.items} onChange={(items) => patch(s.id, { items })} spec={f.item} />}
                {f.text && <div className="space-y-1.5"><Label>{f.text}</Label><Textarea aria-label={f.text} rows={4} value={s.text} onChange={(e) => patch(s.id, { text: e.target.value })} /></div>}
                <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button type="button" variant="outline" size="sm" onClick={() => { const a = [...d.sections]; a.splice(i + 1, 0, { ...structuredClone(s), id: newId() }); change({ ...d, sections: a }); }}><Copy />Duplicate</Button>
                  <Button type="button" variant="outline" size="sm" className="text-destructive" onClick={() => { if (confirm("এই section মুছে ফেলবেন?")) change({ ...d, sections: d.sections.filter((x) => x.id !== s.id) }); }}><Trash2 />মুছুন</Button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      <div className={`${box} flex flex-col gap-2 p-3 sm:flex-row`}>
        <select aria-label="নতুন section-এর ধরন" className={selectCls} value={adding} onChange={(e) => setAdding(e.target.value as SectionType)}>
          {(Object.keys(SECTION_TYPES) as SectionType[]).map((t) => <option key={t} value={t}>{SECTION_TYPES[t].label}</option>)}
        </select>
        <Button type="button" className="shrink-0" onClick={() => { const s = newSection(adding); change({ ...d, sections: [...d.sections, s] }); setOpen(s.id); }}><Plus />Section যোগ করুন</Button>
      </div>
      {others.length > 0 && (
        <select aria-label="অন্য course থেকে design copy" className={selectCls} value="" onChange={(e) => {
          const from = others.find((r) => r.id === e.target.value);
          if (from && confirm("এখনকার section-গুলো বদলে ওই course-এর design বসবে। চালিয়ে যাবেন?")) change({ ...structuredClone(from["page_sections"] as PageDesign), enabled: d.enabled });
        }}>
          <option value="">অন্য course থেকে design copy করুন…</option>
          {others.map((r) => <option key={r.id} value={r.id}>{String(r["title"])}</option>)}
        </select>
      )}

      <div className="scroll-surface sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-border py-4">
        <span role="status" className="text-xs text-muted-foreground">{dirty ? "Save করা হয়নি" : ""}</span>
        <div className="flex gap-2">
          {row["status"] === "published" && <Button asChild variant="outline"><a href={`/courses/${String(row["slug"])}`} target="_blank" rel="noreferrer"><ExternalLink />Page দেখুন</a></Button>}
          <Button type="button" onClick={save} disabled={busy}><Save />{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </div>
  );
}
