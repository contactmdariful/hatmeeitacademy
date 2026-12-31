import { CurriculumEditor } from "./CurriculumEditor";
import { ClassroomFeed } from "./ClassroomFeed";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useBlocker } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Check, Eye, ExternalLink, History, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminDelete, adminList, adminSave } from "@/lib/cms.functions";
import { buildSchema, getResource, slugify, type FieldDef, type ResourceDef } from "@/lib/cms-config";
import { ImageField } from "./ImageField";
import { PageHistory } from "./PageHistory";
import { isPolicySlug } from "@/lib/policy-rules";
import { AboutContentField } from "./AboutContentField";
import { Markdown } from "@/components/site/Markdown";
import { myAccessQuery } from "@/lib/access.functions";
import { listMentorAccounts, linkMentorAccount } from "@/lib/access.functions";

export type Row = Record<string, unknown> & { id: string };

export const resourceQuery = (resource: string) =>
  queryOptions({ queryKey: ["admin", "res", resource], queryFn: () => adminList({ data: { resource } }) as Promise<Row[]> });

function defaults(def: ResourceDef, row?: Row | null) {
  const v: Record<string, unknown> = {};
  for (const f of def.fields) {
    const cur = row?.[f.key];
    if (def.table === "courses" && f.key === "price" && !row) v[f.key] = "0";
    else if (f.type === "tags") v[f.key] = Array.isArray(cur) ? cur.join(", ") : "";
    else if (f.type === "about-content") v[f.key] = cur ?? null;
    else if (f.type === "switch") v[f.key] = row ? Boolean(cur) : f.key === "is_active" || f.key === "is_published";
    else if (f.type === "mentors") v[f.key] = (cur as string[]) ?? [];
    else if (f.type === "select") v[f.key] = (cur as string) ?? f.options?.[0];
    else if (f.type === "relation") v[f.key] = (cur as string) ?? "none";
    else v[f.key] = cur == null ? "" : String(cur);
  }
  return v;
}

function cell(v: unknown, key: string) {
  if (typeof v === "boolean") return v ? <Badge>Yes</Badge> : <Badge variant="outline">No</Badge>;
  if (key === "status") return <Badge variant={v === "published" ? "default" : "secondary"} className="capitalize">{String(v)}</Badge>;
  if (key.endsWith("_at") && v) return new Date(String(v)).toLocaleDateString("en-GB");
  if (key === "price") return `৳${Number(v).toLocaleString()}`;
  return <span className="line-clamp-1">{v == null ? "—" : String(v)}</span>;
}

export function ResourceManager({ resource, policiesOnly = false }: { resource: string; policiesOnly?: boolean }) {
  const def = getResource(resource);
  const { data: rows } = useSuspenseQuery(resourceQuery(resource));
  const qc = useQueryClient();
  const del = useServerFn(adminDelete);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [filter, setFilter] = useState("");
  const [history, setHistory] = useState<Row | null>(null);

  const delM = useMutation({
    mutationFn: (id: string) => del({ data: { resource, id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "res", resource] });
      qc.invalidateQueries({ queryKey: ["public"] });
      toast.success("Deleted");
      setDeleting(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const shown = useMemo(
    () => rows.filter((r) => (!policiesOnly || isPolicySlug(r["slug"])) && (!filter || String(r[def?.titleField ?? "title"] ?? "").toLowerCase().includes(filter.toLowerCase()))),
    [rows, filter, def?.titleField, policiesOnly],
  );
  if (!def) return null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{policiesOnly ? "Policies" : def.label}</h1>
          <p className="text-sm text-muted-foreground">{shown.length} total</p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-2">
          <Input placeholder="Filter…" value={filter} onChange={(e) => setFilter(e.target.value)} className="w-48 max-w-full" />
          {!def.readOnlyCreate && !policiesOnly && <Button asChild><Link to="/admin/content/$resource/new" params={{ resource }}><Plus className="mr-1 h-4 w-4" />New {def.singular}</Link></Button>}
        </div>
      </div>

      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card" role="region" aria-label={`${policiesOnly ? "Policies" : def.label} table`}>
        <Table>
          <TableHeader>
            <TableRow>
              {def.columns.map((c) => <TableHead key={c} className="capitalize">{c.replace(/_/g, " ")}</TableHead>)}
              <TableHead className="w-32 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow><TableCell colSpan={def.columns.length + 1} className="py-10 text-center text-muted-foreground">Nothing here yet.</TableCell></TableRow>
            )}
            {shown.map((r) => {
              const path = def.publicPath?.(r);
              const isPublic = path && (!def.statusField || r[def.statusField] === "published");
              return (
                <TableRow key={r.id}>
                  {def.columns.map((c) => <TableCell key={c} className="max-w-xs">{cell(r[c], c)}</TableCell>)}
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      {isPublic && <Button asChild size="icon" variant="ghost" aria-label="View on website"><a href={path} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>}
                      <Button asChild size="icon" variant="ghost" aria-label="Edit" title="Edit">{policiesOnly ? <Link to="/admin/policies/$id/edit" params={{ id: r.id }}><Pencil className="h-4 w-4" /></Link> : <Link to="/admin/content/$resource/$id/edit" params={{ resource, id: r.id }}><Pencil className="h-4 w-4" /></Link>}</Button>
                      {resource === "pages" && <Button size="icon" variant="ghost" onClick={() => setHistory(r)} aria-label="Version history" title="Version history"><History className="h-4 w-4" /></Button>}
                      {!policiesOnly && <Button size="icon" variant="ghost" onClick={() => setDeleting(r)} aria-label="Delete" title="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Sheet open={history !== null} onOpenChange={(open) => !open && setHistory(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl"><SheetHeader><SheetTitle>Version history — {String(history?.["title"] ?? "")}</SheetTitle></SheetHeader>{history && <PageHistory id={history.id} />}</SheetContent>
      </Sheet>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this {def.singular}?</AlertDialogTitle>
            <AlertDialogDescription>"{String(deleting?.[def.titleField] ?? "")}" will be permanently removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); deleting && delM.mutate(deleting.id); }} disabled={delM.isPending}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RelationSelect({ field, value, onChange }: { field: FieldDef; value: string; onChange: (v: string) => void }) {
  const rel = getResource(field.relation ?? "");
  const { data = [] } = useQuery(resourceQuery(field.relation ?? ""));
  if (!rel) return null;
  return (
    <Select value={value || "none"} onValueChange={onChange}>
      <SelectTrigger id={field.key}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">— None —</SelectItem>
        {data.map((r) => <SelectItem key={r.id} value={r.id}>{String(r[rel.titleField])}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function MentorPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data = [], isError } = useQuery({ ...resourceQuery("mentors"), retry: false });
  if (isError) return <p className="text-xs text-muted-foreground">You need mentor management access to link mentors.</p>;
  if (!data.length) return <p className="text-xs text-muted-foreground">Add mentors first in Admin → Mentors.</p>;
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {data.map((m) => (
        <label key={m.id} className="flex items-center gap-2 rounded-md border border-border p-2 text-sm">
          <Checkbox checked={value.includes(m.id)} onCheckedChange={(c) => onChange(c ? [...value, m.id] : value.filter((x) => x !== m.id))} />
          {String(m["name"])}
        </label>
      ))}
    </div>
  );
}

export function ResourceForm({ resource, def, row, onDone, onSaved, fullPage = false, initialStep = "information", extraTab, extraTabs }: { resource: string; def: ResourceDef; row: Row | null; onDone: () => void; onSaved?: (row: Row) => void; fullPage?: boolean; initialStep?: string; extraTab?: { id: string; label: string; content: ReactNode }; extraTabs?: { id: string; label: string; content: ReactNode }[] }) {
  const extras = [...(extraTabs ?? []), ...(extraTab ? [extraTab] : [])];
  const [step, setStep] = useState(initialStep);
  const [previewFields, setPreviewFields] = useState<string[]>([]);
  const [savedOnce, setSavedOnce] = useState(false);
  const course = resource === "courses";
  const { data: access } = useQuery(myAccessQuery());
  const qc = useQueryClient();
  const save = useServerFn(adminSave);
  const schema = useMemo(() => buildSchema(def), [def]);
  const form = useForm<Record<string, unknown>>({ resolver: zodResolver(schema as any), defaultValues: defaults(def, row) });
  const m = useMutation({
    mutationFn: (values: Record<string, unknown>) => save({ data: { resource, id: row?.id ?? null, values } }),
    onSuccess: (saved: Row) => {
      qc.setQueryData<Row[]>(["admin", "res", resource], (rows) => rows ? rows.some((item) => item.id === saved.id) ? rows.map((item) => item.id === saved.id ? saved : item) : [...rows, saved] : [saved]);
      void Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "res", resource] }),
        qc.invalidateQueries({ queryKey: ["public"] }),
        qc.invalidateQueries({ queryKey: ["admin", "audit-logs"] }),
        qc.invalidateQueries({ queryKey: ["admin", "page-history"] }),
      ]);
      qc.invalidateQueries({ queryKey: ["admin", "builder-courses"] });
      qc.invalidateQueries({ queryKey: ["admin", "course-options"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      form.reset(defaults(def, saved));
      setSavedOnce(true);
      toast.success("Saved");
      if (onSaved) onSaved(saved); else onDone();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  useEffect(() => {
    if (!form.formState.isDirty) return;
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [form.formState.isDirty]);
  const errs = form.formState.errors;
  useBlocker({ disabled: !fullPage || !form.formState.isDirty, enableBeforeUnload: false, shouldBlockFn: () => !confirm("Discard unsaved changes?") });
  const titleKey = def.titleField;

  return (
    <div>
      {resource==="mentors"&&row&&<MentorAccountLink row={row} />}
      {course && <Tabs value={step} onValueChange={(next) => { if (form.formState.isDirty && !confirm("Discard unsaved changes?")) return; if (form.formState.isDirty) form.reset(defaults(def,row)); setStep(next); }} className="mt-5">
        <TabsList className="h-auto flex-wrap justify-start gap-1">
          {([["information","Basic info"],["format","Pricing & access"],["curriculum","Curriculum"],["mentors","Mentors"],["live","Live classes"],["review","Review & publication"],...(row ? extras.map((x) => [x.id, x.label]) : [])] as unknown as ReadonlyArray<readonly [string, string]>).filter(([id]) => id !== "live" || (["live","hybrid"].includes(String(form.watch("delivery"))) && !!access?.permissions.includes("learning.announce"))).map(([id,label]) => <TabsTrigger key={id} value={id} disabled={!row && ["curriculum","live"].includes(id)}>{label}</TabsTrigger>)}
        </TabsList>
      </Tabs>}
      {course && row && extras.find((x) => x.id === step) ? <div className="mt-6">{extras.find((x) => x.id === step)!.content}</div> : course && step === "curriculum" && row ? <div className="mt-6"><CurriculumEditor courseId={row.id} /></div> : course && step === "live" && row ? <div className="mt-6"><ClassroomFeed courseId={row.id} /></div> :
    <form method="post" onSubmit={form.handleSubmit((v) => m.mutate(v), (errors) => { const key = Object.keys(errors)[0]; toast.error(String(key ? errors[key]?.message || "Check the fields" : "Check the fields")); if (course && key) setStep(["price","sale_price","access_days","delivery"].includes(key) ? "format" : ["status","scheduled_at"].includes(key) ? "review" : "information"); })} className={fullPage && !course ? "mt-7 grid min-w-0 grid-cols-1 gap-x-8 gap-y-6 pb-4 md:grid-cols-2" : "mt-6 space-y-5 pb-10"} noValidate>
      {course && step === "review" && <div className="border-b border-border pb-4 text-sm"><p className="font-semibold">{String(form.watch("title") || "Untitled course")}</p><p className="text-muted-foreground capitalize">{String(form.watch("delivery"))} · {form.watch("access_days") ? `${form.watch("access_days")} days access` : "Lifetime access"}</p></div>}
      {course && step === "format" && <div className="space-y-2"><Label>Access duration</Label><Select value={form.watch("access_days") ? "limited" : "lifetime"} onValueChange={(v) => form.setValue("access_days", v === "lifetime" ? "" : "365", { shouldDirty: true })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="lifetime">Lifetime</SelectItem><SelectItem value="limited">Limited time</SelectItem></SelectContent></Select></div>}
      {def.fields.filter((f) => {
        if (f.type === "about-content" && form.watch("slug") !== "about") return false;
        if (!course) return true;
        if (f.key === "scheduled_at" && form.watch("status") !== "scheduled") return false;
        const format = ["delivery","level","price","sale_price","access_days","duration_text","offer_label","offer_ends_at","enrollment_closed","enrollment_closed_note"];
        if (f.key === "enrollment_closed_note" && !form.watch("enrollment_closed")) return false;
        if (step === "format") return format.includes(f.key) && (f.key !== "access_days" || !!form.watch("access_days"));
        if (step === "mentors") return f.key === "mentor_ids";
        if (step === "review") return ["status","scheduled_at","is_featured"].includes(f.key);
        return ![...format,"mentor_ids","status","scheduled_at","is_featured"].includes(f.key);
      }).map((f) => (
        <div key={f.key} className={`min-w-0 space-y-2 ${fullPage && !course && (["markdown", "about-content"].includes(f.type) || ["title", "question", "quote", "message"].includes(f.key)) ? "md:col-span-2" : ""}`}>
          {f.type !== "switch" && <Label htmlFor={f.key}>{f.label}{f.required && <span className="text-primary"> *</span>}</Label>}
          <Controller
            control={form.control}
            name={f.key}
            render={({ field }) => {
              const val = field.value as any;
              switch (f.type) {
                case "about-content": return <AboutContentField value={val} onChange={field.onChange} />;
                case "datetime": {
                  const date = val ? new Date(val) : null;
                  const display = date && !Number.isNaN(date.getTime()) ? new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16) : "";
                  return <Input id={f.key} type="datetime-local" value={display} onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value).toISOString() : null)} />;
                }
                case "tags": return <Input id={f.key} {...field} value={Array.isArray(val) ? val.join(", ") : val ?? ""} />;
                case "date": return <Input id={f.key} type="date" {...field} value={val ?? ""} />;
                case "textarea": return <Textarea id={f.key} rows={3} {...field} value={val ?? ""} />;
                case "markdown": return <div className="overflow-hidden rounded-md border border-border"><div className="flex items-center justify-end gap-1 border-b border-border bg-muted/30 p-1"><Button type="button" size="sm" variant={!previewFields.includes(f.key) ? "secondary" : "ghost"} aria-pressed={!previewFields.includes(f.key)} onClick={() => setPreviewFields(keys => keys.filter(key => key !== f.key))}><Pencil className="h-3.5 w-3.5" />Write</Button><Button type="button" size="sm" variant={previewFields.includes(f.key) ? "secondary" : "ghost"} aria-pressed={previewFields.includes(f.key)} onClick={() => setPreviewFields(keys => [...keys.filter(key => key !== f.key), f.key])}><Eye className="h-3.5 w-3.5" />Preview</Button></div>{previewFields.includes(f.key) ? <div className="min-h-80 break-words p-5"><Markdown>{String(val ?? "")}</Markdown></div> : <Textarea id={f.key} rows={fullPage ? 16 : 12} className="min-h-80 rounded-none border-0 font-mono text-sm leading-relaxed shadow-none" {...field} value={val ?? ""} />}</div>;
                case "number": return <Input id={f.key} type="number" step="any" min={0} {...field} value={val ?? ""} />;
                case "switch": return <label className="flex items-center gap-3 text-sm font-medium"><Switch checked={!!val} onCheckedChange={field.onChange} />{f.label}</label>;
                case "select": return (
                  <Select value={val} onValueChange={field.onChange}>
                    <SelectTrigger id={f.key}><SelectValue /></SelectTrigger>
                    <SelectContent>{(f.options ?? []).filter((o) => !course || f.key !== "status" || !["published","scheduled"].includes(o) || access?.permissions.includes("courses.publish") || form.watch("status") === o).map((o) => <SelectItem key={o} value={o} className="capitalize">{o === "review" ? "Pending Review" : o}</SelectItem>)}</SelectContent>
                  </Select>
                );
                case "relation": return <RelationSelect field={f} value={val} onChange={field.onChange} />;
                case "mentors": return <MentorPicker value={val ?? []} onChange={field.onChange} />;
                case "image": return <ImageField id={f.key} value={val ?? ""} onChange={field.onChange} />;
                case "slug": return (
                  <div className="flex gap-2">
                    <Input id={f.key} className="min-w-0" {...field} value={val ?? ""} />
                    <Button type="button" variant="outline" className="shrink-0" onClick={() => field.onChange(slugify(String(form.getValues(titleKey) ?? "")))}>From title</Button>
                  </div>
                );
                default: return <Input id={f.key} {...field} value={val ?? ""} />;
              }
            }}
          />
          {f.type === "markdown" && <p className="text-xs text-muted-foreground">Formatting: ## Heading, **bold**, *italic*, - list, [link](https://…). Bangla and English both work.</p>}
          {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
          {errs[f.key] && <p className="text-xs text-destructive">{String(errs[f.key]?.message ?? "Invalid")}</p>}
        </div>
      ))}
      <div className={fullPage && !course ? "scroll-surface sticky bottom-0 z-20 col-span-full flex flex-wrap items-center justify-between gap-3 border-t border-border py-4" : "flex gap-2 border-t border-border pt-5"}>
        {fullPage && !course && <span role="status" className="flex items-center gap-2 text-xs text-muted-foreground">{form.formState.isDirty ? "Unsaved changes" : savedOnce ? <><Check className="h-4 w-4 text-success" />All changes saved</> : ""}</span>}
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => { if (fullPage || !form.formState.isDirty || confirm("Discard unsaved changes?")) onDone(); }}>{fullPage ? course ? "Back to courses" : "Back to list" : "Close"}</Button>
        <Button type="submit" disabled={m.isPending}><Save className="h-4 w-4" />{m.isPending ? "Saving…" : resource === "pages" && form.watch("status") === "published" ? "Save & publish" : "Save"}</Button></div>
      </div>
    </form>}
    </div>
  );
}
function MentorAccountLink({row}:{row:Row}) {
  const {data=[]}=useQuery({queryKey:["admin","mentor-accounts"],queryFn:()=>listMentorAccounts()});
  const [userId,setUserId]=useState(String(row["user_id"]??""));const qc=useQueryClient();const save=useServerFn(linkMentorAccount);
  const m=useMutation({mutationFn:()=>save({data:{mentorId:row.id,userId}}),onSuccess:()=>{qc.invalidateQueries({queryKey:["admin"]});qc.invalidateQueries({queryKey:["mentor"]});toast.success("Mentor account linked");},onError:(e:Error)=>toast.error(e.message)});
  return <div className="mt-5 space-y-2 border-b border-border pb-4"><Label>Authorized Mentor account</Label><Select value={userId} onValueChange={setUserId}><SelectTrigger><SelectValue placeholder="Choose Mentor account" /></SelectTrigger><SelectContent>{data.map(p=><SelectItem key={p.id} value={p.id}>{p.full_name||p.email}</SelectItem>)}</SelectContent></Select><Button type="button" variant="outline" disabled={!userId||m.isPending} onClick={()=>m.mutate()}>Link account</Button></div>;
}
