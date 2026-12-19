import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, ExternalLink, Eye, GripVertical, Laptop, Pencil, Plus, Save, Smartphone, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ImageField } from "./ImageField";
import { resourceQuery, type Row } from "./ResourceManager";
import { lq } from "@/lib/lms.functions";
import { bq } from "@/lib/batches.functions";
import { ICONS, SECTION_TYPES, newId, newSection, saveCoursePage, starterDesign, type PageDesign, type PageItem, type PageSection, type SectionType } from "@/lib/course-page";

const selectCls = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const box = "rounded-2xl border border-border bg-card";

/** What each section type looks like on the page, in one line, for the "add section" picker. */
const TYPE_HINT: Record<SectionType, string> = {
  pains: "সমস্যাগুলো আলাদা কার্ডে",
  outcomes: "কোর্স শেষে কী পাবে",
  method: "৩ ধাপে শেখানোর পদ্ধতি",
  guarantee: "মানি-ব্যাক গ্যারান্টি বক্স",
  cards: "আইকনসহ কার্ড (সাপোর্ট, সুবিধা)",
  steps: "১, ২, ৩ ধাপের তালিকা",
  checklist: "টিক চিহ্নসহ তালিকা",
  modules: "নিজে লেখা মডিউল তালিকা",
  curriculum: "আসল lesson থেকে সিলেবাস",
  mentor: "মেন্টরের বড় ছবি ও পরিচয়",
  text: "লেখা + ছবি (রিফান্ড ইত্যাদি)",
  faq: "প্রশ্ন-উত্তর",
  offer: "দাম ও এনরোল বক্স",
};

/** Drag-to-reorder for a list; the grip is the drag handle so text fields stay selectable. */
function useReorder<T>(list: T[], onChange: (next: T[]) => void) {
  const from = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const handle = (i: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      from.current = i;
      e.dataTransfer.effectAllowed = "move";
      const row = (e.currentTarget as HTMLElement).closest("[data-reorder-row]");
      if (row) e.dataTransfer.setDragImage(row, 16, 16);
    },
    onDragEnd: () => { from.current = null; setOver(null); },
  });
  const target = (i: number) => ({
    onDragOver: (e: DragEvent) => { if (from.current === null) return; e.preventDefault(); setOver(i); },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const a = from.current;
      from.current = null; setOver(null);
      if (a === null || a === i) return;
      const next = [...list];
      const [moved] = next.splice(a, 1);
      next.splice(i, 0, moved!);
      onChange(next);
    },
  });
  return { handle, target, over };
}

function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const Cur = (ICONS as Record<string, typeof Check>)[value] ?? Check;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="আইকন বদলান" className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-input bg-background text-primary hover:bg-muted"><Cur className="h-5 w-5" /></button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2" align="start">
        <div className="grid grid-cols-6 gap-1">
          {Object.entries(ICONS).map(([k, I]) => (
            <button key={k} type="button" title={k} aria-label={k} onClick={() => { onChange(k); setOpen(false); }}
              className={`grid h-10 place-items-center rounded-md hover:bg-muted ${k === value ? "bg-primary/15 text-primary ring-1 ring-primary" : "text-foreground"}`}><I className="h-5 w-5" /></button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Items({ items, onChange, spec }: { items: PageItem[]; onChange: (v: PageItem[]) => void; spec: { title: string; text?: string; icon?: boolean } }) {
  const set = (i: number, p: Partial<PageItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, by: number) => { const a = [...items]; [a[i], a[i + by]] = [a[i + by]!, a[i]!]; onChange(a); };
  const dnd = useReorder(items, onChange);
  return (
    <div className="space-y-2">
      {items.map((x, i) => (
        <div key={i} data-reorder-row {...dnd.target(i)} className={`space-y-2 rounded-xl border bg-background/50 p-2.5 ${dnd.over === i ? "border-primary" : "border-border"}`}>
          <div className="flex items-center gap-1.5">
            <span {...dnd.handle(i)} aria-label="ধরে টেনে সাজান" title="ধরে টেনে সাজান" className="grid h-10 w-6 shrink-0 cursor-grab place-items-center text-muted-foreground active:cursor-grabbing"><GripVertical className="h-4 w-4" /></span>
            {spec.icon && <IconPicker value={x.icon} onChange={(icon) => set(i, { icon })} />}
            <Input aria-label={spec.title} placeholder={spec.title} value={x.title} onChange={(e) => set(i, { title: e.target.value })} />
            <div className="flex shrink-0">
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="উপরে" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="নিচে" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="মুছুন" onClick={() => onChange(items.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
            </div>
          </div>
          {spec.text && <Textarea aria-label={spec.text} placeholder={spec.text} rows={2} value={x.text} onChange={(e) => set(i, { text: e.target.value })} />}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, { icon: "check", title: "", text: "" }])}><Plus />আরেকটা যোগ করুন</Button>
    </div>
  );
}

/** Live preview: the real public page inside an iframe, so phone and desktop breakpoints behave exactly as on the site. */
function LivePreview({ data, device, focus, onPick }: { data: { c: unknown; design: PageDesign }; device: "mobile" | "desktop"; focus: { id: string; n: number } | null; onPick: (id: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const latest = useRef(data);
  latest.current = data;
  const post = useCallback((msg: unknown) => frame.current?.contentWindow?.postMessage(msg, window.location.origin), []);
  const send = useCallback(() => post({ type: "hm-preview-data", ...latest.current }), [post]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as { type?: string; id?: string };
      if (m?.type === "hm-preview-ready") send();
      if (m?.type === "hm-preview-click" && m.id) onPick(m.id);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [send, onPick]);

  useEffect(() => { const t = setTimeout(send, 120); return () => clearTimeout(t); }, [data, send]);
  useEffect(() => { if (focus) post({ type: "hm-preview-scroll", id: focus.id }); }, [focus, post]);
  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver(([e]) => e && setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const W = device === "mobile" ? 390 : 1240;
  const scale = size.w ? Math.min(1, (size.w - (device === "mobile" ? 24 : 0)) / W) : 1;
  return (
    <div ref={wrap} className="h-full w-full overflow-hidden rounded-2xl border border-border bg-muted/40">
      <div className="mx-auto h-full" style={{ width: W * scale }}>
        <iframe ref={frame} title="Live preview" src="/course-preview" onLoad={send}
          style={{ width: W, height: size.h && scale ? size.h / scale : "100%", transform: `scale(${scale})`, transformOrigin: "top left", border: 0, background: "transparent" }}
          className={device === "mobile" ? "rounded-xl shadow-lg" : ""} />
      </div>
    </div>
  );
}

/** Course → Page Design: arrange and edit the sections of the public course details page, with a live preview. */
export function CoursePageDesigner({ row }: { row: Row }) {
  const qc = useQueryClient();
  const [d, setD] = useState<PageDesign>(() => (row["page_sections"] as PageDesign | null) ?? starterDesign());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const courses = useQuery(resourceQuery("courses"));
  const mentors = useQuery(resourceQuery("mentors"));
  const curriculum = useQuery(lq.curriculum(row.id as string));
  const batches = useQuery({ ...bq.list(row.id as string), retry: false });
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
  const dnd = useReorder(d.sections, (sections) => change({ ...d, sections }));

  const select = (id: string | null) => { setOpen(id); if (id) setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 })); };
  const pickFromPreview = useCallback((id: string) => {
    setOpen(id);
    setView("edit");
    setTimeout(() => document.getElementById(`pd-row-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  }, []);

  const save = useCallback(async () => {
    setBusy(true);
    try {
      const saved = await saveCoursePage(row.id as string, d);
      qc.setQueryData<Row[]>(["admin", "res", "courses"], (rows) => rows?.map((r) => (r.id === row.id ? { ...r, page_sections: saved } : r)));
      void qc.invalidateQueries({ queryKey: ["course"] });
      void qc.invalidateQueries({ queryKey: ["public"] });
      setDirty(false);
      toast.success("Page saved — website-এ এখনই দেখা যাবে");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save");
    } finally { setBusy(false); }
  }, [d, qc, row.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && dirty) { e.preventDefault(); void save(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, save]);

  // What the public page would receive for this course, assembled from admin data so unsaved edits show instantly.
  const preview = useMemo(() => {
    const secs = [...(curriculum.data?.sections ?? [])].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    const lessons = (curriculum.data?.lessons ?? []).filter((l: any) => l.is_published);
    const lessonOf = (l: any) => ({ id: l.id, title: l.title, lesson_type: l.lesson_type, duration_minutes: l.duration_minutes ?? null, is_preview: !!l.is_preview });
    const outline = [
      ...secs.map((s: any) => ({ id: s.id, title: s.title, lessons: lessons.filter((l: any) => l.section_id === s.id).map(lessonOf) })),
      ...(lessons.some((l: any) => !l.section_id) ? [{ id: null, title: "Lessons", lessons: lessons.filter((l: any) => !l.section_id).map(lessonOf) }] : []),
    ].filter((s) => s.lessons.length);
    const ids = (row["mentor_ids"] as string[] | undefined) ?? [];
    const team = (mentors.data ?? []).filter((m) => ids.includes(m.id as string)).map((m) => ({ name: m["name"], slug: m["slug"], headline: m["headline"], photo_url: m["photo_url"] }));
    const b = (batches.data?.batches ?? []).filter((x) => x.status !== "completed").sort((a, z) => String(a.starts_on ?? "9999").localeCompare(String(z.starts_on ?? "9999")))[0];
    const delivery = String(row["delivery"] ?? "recorded");
    return {
      c: {
        ...row, slug: String(row["slug"] ?? ""), outline, mentors: team,
        enrollment_closed: !!row["enrollment_closed"], enrollment_closed_note: String(row["enrollment_closed_note"] ?? ""),
        batch: b && delivery !== "recorded" ? { name: b.name, starts_on: b.starts_on, schedule_text: b.schedule_text, status: b.status } : null,
      },
      design: d,
    };
  }, [row, d, curriculum.data, mentors.data, batches.data]);

  const sectionRow = (s: PageSection, i: number) => {
    const f = SECTION_TYPES[s.type].fields;
    const isOpen = open === s.id;
    return (
      <div key={s.id} id={`pd-row-${s.id}`} data-section data-reorder-row {...dnd.target(i)} className={`${box} ${s.enabled ? "" : "opacity-60"} ${dnd.over === i ? "border-primary" : ""} ${isOpen ? "ring-1 ring-primary/50" : ""}`}>
        <div className="flex items-center gap-0.5 p-1.5 pl-1">
          <span {...dnd.handle(i)} aria-label="ধরে টেনে সাজান" title="ধরে টেনে সাজান" className="hidden h-10 w-6 shrink-0 cursor-grab place-items-center text-muted-foreground active:cursor-grabbing sm:grid"><GripVertical className="h-4 w-4" /></span>
          <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-2 text-left" aria-expanded={isOpen} onClick={() => select(isOpen ? null : s.id)}>
            <ChevronDown className={`h-4 w-4 shrink-0 text-primary transition-transform ${isOpen ? "rotate-180" : ""}`} />
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.title || "(নাম ছাড়া section)"}</span><span className="block truncate text-xs text-muted-foreground">{SECTION_TYPES[s.type].label}</span></span>
          </button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="উপরে নাও" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label="নিচে নাও" disabled={i === d.sections.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
          <Switch aria-label="Section দেখাও" checked={s.enabled} onCheckedChange={(v) => patch(s.id, { enabled: v })} className="mx-1" />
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
  };

  const heroOpen = open === "hero";
  return (
    <div className="space-y-4 py-4">
      {/* Toolbar */}
      <div className="scroll-surface sticky top-0 z-20 -mx-1 flex flex-wrap items-center justify-between gap-2 border-b border-border px-1 py-2.5">
        <div className="flex items-center gap-2">
          <div role="tablist" aria-label="Edit or preview" className="flex rounded-full border border-border p-0.5 lg:hidden">
            {([["edit", "Edit", Pencil], ["preview", "Preview", Eye]] as const).map(([k, label, I]) => (
              <button key={k} role="tab" aria-selected={view === k} type="button" onClick={() => setView(k)} className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-sm ${view === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}><I className="h-3.5 w-3.5" />{label}</button>
            ))}
          </div>
          <div role="group" aria-label="Preview device" className="hidden rounded-full border border-border p-0.5 sm:flex">
            {([["mobile", "Mobile", Smartphone], ["desktop", "Desktop", Laptop]] as const).map(([k, label, I]) => (
              <button key={k} type="button" aria-pressed={device === k} onClick={() => setDevice(k)} className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-sm ${device === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}><I className="h-3.5 w-3.5" />{label}</button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span role="status" className={`text-xs ${dirty ? "font-medium text-amber-500" : "text-muted-foreground"}`}>{dirty ? "● Save করা হয়নি" : "✓ Save করা আছে"}</span>
          {row["status"] === "published" && <Button asChild variant="outline" size="sm"><a href={`/courses/${String(row["slug"])}`} target="_blank" rel="noreferrer"><ExternalLink />Live page</a></Button>}
          <Button type="button" size="sm" onClick={save} disabled={busy || !dirty}><Save />{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]">
        {/* Editor */}
        <div className={`min-w-0 space-y-3 ${view === "edit" ? "" : "hidden lg:block"}`}>
          <div className={`${box} flex items-center justify-between gap-4 p-4`}>
            <div><p className="font-semibold">এই design website-এ দেখাও</p><p className="text-sm text-muted-foreground">{d.enabled ? "চালু আছে — Save করলেই পাবলিক পেজে বদলে যাবে।" : "বন্ধ — website-এ এখনো আগের সাধারণ পেজ দেখাচ্ছে।"}</p></div>
            <Switch aria-label="এই design website-এ দেখাও" checked={d.enabled} onCheckedChange={(v) => change({ ...d, enabled: v })} />
          </div>
          <p className="rounded-xl bg-primary/10 px-4 py-3 text-xs">Price, offer-এর তারিখ, cover ছবি, intro video আর <b>ভর্তি বন্ধ/চালু</b> বদলাতে <b>Course info</b> tab-এ যান। ব্যাচ বদলাতে Live Classes → Batches।</p>

          <div id="pd-row-hero" className={`${box} ${heroOpen ? "ring-1 ring-primary/50" : ""}`}>
            <button type="button" className="flex min-h-12 w-full items-center gap-2 px-4 text-left" aria-expanded={heroOpen} onClick={() => select(heroOpen ? null : "hero")}>
              <ChevronDown className={`h-4 w-4 shrink-0 text-primary transition-transform ${heroOpen ? "rotate-180" : ""}`} />
              <span><span className="block text-sm font-semibold">উপরের অংশ (Hero)</span><span className="block text-xs text-muted-foreground">Headline, button, ৩টা তথ্য, "যা পাচ্ছেন"</span></span>
            </button>
            {heroOpen && (
              <div className="space-y-4 border-t border-border p-4">
                <div className="space-y-1.5"><Label htmlFor="pd-headline">বড় headline (ফাঁকা থাকলে course-এর নাম)</Label><Input id="pd-headline" value={d.hero.headline} onChange={(e) => hero({ headline: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="pd-sub">Headline-এর নিচের লেখা</Label><Textarea id="pd-sub" rows={3} value={d.hero.subheadline} onChange={(e) => hero({ subheadline: e.target.value })} /></div>
                <div className="space-y-1.5"><Label htmlFor="pd-cta">Button-এর লেখা</Label><Input id="pd-cta" value={d.hero.cta} onChange={(e) => hero({ cta: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Video-র নিচের ৩টা তথ্য</Label><Items items={d.hero.stats} onChange={(stats) => hero({ stats })} spec={{ title: "যেমন: ১৬টি", text: "যেমন: Live class", icon: true }} /></div>
                <div className="space-y-1.5"><Label>Price card-এ "যা পাচ্ছেন"</Label><Items items={d.hero.includes} onChange={(includes) => hero({ includes })} spec={{ title: "লাইন", icon: true }} /></div>
              </div>
            )}
          </div>

          <p className="pt-1 text-sm font-semibold">Section-গুলো <span className="font-normal text-muted-foreground">— ধরে টেনে বা ↑↓ দিয়ে সাজান</span></p>
          {d.sections.map(sectionRow)}

          <div className={`${box} p-3`}>
            <Button type="button" variant={adding ? "secondary" : "default"} className="w-full" onClick={() => setAdding(!adding)}><Plus />নতুন Section যোগ করুন</Button>
            {adding && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {(Object.keys(SECTION_TYPES) as SectionType[]).map((t) => (
                  <button key={t} type="button" onClick={() => { const s = newSection(t); change({ ...d, sections: [...d.sections, s] }); setAdding(false); select(s.id); setTimeout(() => document.getElementById(`pd-row-${s.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); }}
                    className="rounded-xl border border-border p-3 text-left transition-colors hover:border-primary hover:bg-primary/5">
                    <span className="block text-sm font-semibold">{SECTION_TYPES[t].label}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{TYPE_HINT[t]}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {others.length > 0 && (
            <select aria-label="অন্য course থেকে design copy" className={selectCls} value="" onChange={(e) => {
              const from = others.find((r) => r.id === e.target.value);
              if (from && confirm("এখনকার section-গুলো বদলে ওই course-এর design বসবে। চালিয়ে যাবেন?")) change({ ...structuredClone(from["page_sections"] as PageDesign), enabled: d.enabled });
            }}>
              <option value="">অন্য course থেকে design copy করুন…</option>
              {others.map((r) => <option key={r.id as string} value={r.id as string}>{String(r["title"])}</option>)}
            </select>
          )}
        </div>

        {/* Live preview */}
        <div className={`min-w-0 ${view === "preview" ? "" : "hidden lg:block"} lg:sticky lg:top-16`}>
          <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Eye className="h-3.5 w-3.5" />Live preview — যেকোনো অংশে ক্লিক করলে বাঁ দিকে সেটার এডিটর খুলবে</p>
          <div className="h-[calc(100dvh-13rem)] min-h-[420px] lg:h-[calc(100vh-9rem)]">
            <LivePreview data={preview} device={device} focus={focus} onPick={pickFromPreview} />
          </div>
        </div>
      </div>
    </div>
  );
}
