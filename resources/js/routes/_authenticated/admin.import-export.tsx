import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Loader2, Upload } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SettingsHeader, Section } from "@/components/admin/settings/parts";
import { adminBatches } from "@/lib/batches.functions";
import { bulkEnroll, downloadText, exportCsv, type BulkResult } from "@/lib/data.functions";

export const Route = createFileRoute("/_authenticated/admin/import-export")({
  head: () => seoHead({ title: "Import & export", description: "CSV export and bulk enrollment.", path: "/admin/import-export", noindex: true }),
  component: ImportExport,
});

const sel = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

function ImportExport() {
  const meta = useQuery({ queryKey: ["admin", "exam-courses"], queryFn: () => adminBatches() });
  const [cid, setCid] = useState("");
  const [bid, setBid] = useState("");
  const [csv, setCsv] = useState("");
  const [create, setCreate] = useState(false);
  const [res, setRes] = useState<BulkResult | null>(null);
  const batches = (meta.data?.batches ?? []).filter((b) => b.course_id === cid);
  const ex = useMutation({ mutationFn: exportCsv, onSuccess: (r) => downloadText(r.filename, r.csv), onError: (e: Error) => toast.error(e.message) });
  const imp = useMutation({ mutationFn: () => bulkEnroll({ courseId: cid, batchId: bid || undefined, csv, createMissing: create }), onSuccess: (r) => { setRes(r); toast.success(`Enrolled ${r.enrolled}, created ${r.created}`); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Import & export" description="Download your data as CSV, or enroll many students at once." />
    <Section title="Export" description="Opens in Excel / Google Sheets.">
      <div className="flex flex-wrap gap-2">{(["students", "enrollments", "orders"] as const).map((k) => <Button key={k} variant="outline" disabled={ex.isPending} onClick={() => ex.mutate({ kind: k, courseId: k === "enrollments" && cid ? cid : undefined })} className="capitalize"><Download className="h-4 w-4" />{k}{k === "enrollments" && cid ? " (selected course)" : ""}</Button>)}</div>
    </Section>
    <Section title="Bulk enroll" description="CSV with three columns: name, email, phone. Existing students are matched by email or phone.">
      <div className="space-y-3">
        <select className={sel} value={cid} onChange={(e) => { setCid(e.target.value); setBid(""); }}><option value="">Choose a course…</option>{meta.data?.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
        {batches.length > 0 && <select className={sel} value={bid} onChange={(e) => setBid(e.target.value)}><option value="">No batch</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
        <Textarea rows={7} placeholder={"name,email,phone\nRahim Uddin,rahim@example.com,01712345678"} value={csv} onChange={(e) => setCsv(e.target.value)} />
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm"><Upload className="h-4 w-4" />Load CSV file
          <input type="file" accept=".csv,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); e.target.value = ""; }} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={create} onChange={(e) => setCreate(e.target.checked)} />Create accounts for people who don't have one (password = their phone number; they can change it)</label>
        <Button disabled={!cid || !csv.trim() || imp.isPending} onClick={() => imp.mutate()}>{imp.isPending && <Loader2 className="animate-spin" />}Enroll</Button>
        {res && <div className="rounded-md border border-border p-3 text-sm">
          <p>Enrolled <b>{res.enrolled}</b> · new accounts <b>{res.created}</b> · already enrolled <b>{res.already}</b>{res.in_batch ? <> · added to batch <b>{res.in_batch}</b></> : null}</p>
          {res.failed.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-amber-400">{res.failed.map((f, i) => <li key={i}>Line {f.line}: {f.why}</li>)}</ul>}</div>}
      </div>
    </Section>
  </div>;
}
