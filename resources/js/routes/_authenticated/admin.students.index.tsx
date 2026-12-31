import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { myAccessQuery } from "@/lib/access.functions";
import { createStudent, studentsQuery } from "@/lib/students.functions";
import { PanelKpis } from "@/components/admin/PanelKpi";
import { pageCount, segmentLabels, studentSegments, type StudentSegment } from "@/lib/student-admin-rules";

const meta = (t: string, d: string) => ({ meta: [{ title: t }, { name: "robots", content: "noindex" }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] });
export const Route = createFileRoute("/_authenticated/admin/students/")({
  head: () => meta("Students — Hatmee Admin", "Registered and enrolled students at Hatmee IT Academy."),
  component: StudentsPage,
});
const PAGE = 20;
const day = (v: string) => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });

function StudentsPage() {
  const { data: me } = useSuspenseQuery(myAccessQuery());
  const [segment, setSegment] = useState<StudentSegment>(() => (typeof window !== "undefined" ? (sessionStorage.getItem("admin-students-seg") as StudentSegment) : null) || "all");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setTerm(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => { sessionStorage.setItem("admin-students-seg", segment); }, [segment]);
  const q = useQuery(studentsQuery({ search: term, segment, page, pageSize: PAGE }));
  const pages = pageCount(q.data?.total ?? 0, PAGE);
  return <div className="max-w-[1440px] space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Students</h1><p className="text-sm text-muted-foreground">Registered means an account exists. Enrolled means at least one active, unexpired course access. Staff accounts are not listed.</p></div>
      {me.permissions.includes("students.manage") && <CreateStudent />}
    </div>
    <PanelKpis kind="students" />
    <div className="flex flex-wrap items-center gap-2">
      {studentSegments.map(s => <Button key={s} size="sm" className="rounded-full font-bold" variant={segment === s ? "default" : "outline"} aria-pressed={segment === s} onClick={() => { setSegment(s); setPage(1); }}>{segmentLabels[s]}</Button>)}
      <Input aria-label="Search students" placeholder="Search name, email or phone" value={search} onChange={e => setSearch(e.target.value)} className="ml-auto w-full sm:w-72" />
    </div>
    {q.isError ? <div className="rounded-lg border border-destructive p-6 text-sm"><p>{(q.error as Error).message}</p><Button size="sm" variant="outline" className="mt-3" onClick={() => q.refetch()}>Try again</Button></div> :
    <div className="v5-card overflow-x-auto">
      <Table>
        <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Registered</TableHead><TableHead>Enrollment</TableHead><TableHead>Account</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>
          {q.isPending && Array.from({ length: 5 }).map((_, i) => <TableRow key={i}><TableCell colSpan={5}><div className="h-6 animate-pulse rounded bg-muted" /></TableCell></TableRow>)}
          {q.data?.rows.map(s => <TableRow key={s.id}>
            <TableCell><p className="font-medium">{s.full_name || "Unnamed"}</p><p className="text-xs text-muted-foreground">{s.email}{s.phone ? ` · ${s.phone}` : ""}</p></TableCell>
            <TableCell className="whitespace-nowrap text-xs">{day(s.created_at)}</TableCell>
            <TableCell>{s.enrolled ? <Badge variant="outline" className="text-success">{s.active_courses} active course{s.active_courses === 1 ? "" : "s"}</Badge> : <Badge variant="outline" className="text-muted-foreground">Not enrolled</Badge>}</TableCell>
            <TableCell><Badge variant="outline" className={s.status === "active" ? "text-success" : "text-destructive"}>{s.status}</Badge></TableCell>
            <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link to="/admin/students/$id" params={{ id: s.id }}>View</Link></Button></TableCell>
          </TableRow>)}
          {q.data && !q.data.rows.length && <TableRow><TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">No students match this filter.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>}
    <div className="flex items-center justify-between text-xs text-muted-foreground">
      <span>{q.data?.total ?? 0} student{q.data?.total === 1 ? "" : "s"} · page {page} of {pages}</span>
      <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button></div>
    </div>
  </div>;
}

function CreateStudent() {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "" });
  const qc = useQueryClient();
  const create = useServerFn(createStudent);
  const m = useMutation({
    mutationFn: () => create({ data: f }),
    onSuccess: () => { toast.success("Student account created"); setOpen(false); setF({ fullName: "", email: "", phone: "", password: "" }); qc.invalidateQueries({ queryKey: ["admin", "students"] }); qc.invalidateQueries({ queryKey: ["admin", "dashboard-details"] }); },
    onError: (e: Error) => toast.error(e.message.startsWith("[") ? "Please check the form fields." : e.message),
  });
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button><UserPlus className="h-4 w-4" />Add student</Button></DialogTrigger>
    <DialogContent><DialogHeader><DialogTitle>Add a student</DialogTitle></DialogHeader>
      <form className="space-y-3" onSubmit={e => { e.preventDefault(); m.mutate(); }}>
        <div className="space-y-1"><Label htmlFor="ns-name">Full name</Label><Input id="ns-name" required minLength={2} maxLength={100} value={f.fullName} onChange={e => setF({ ...f, fullName: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="ns-email">Email</Label><Input id="ns-email" type="email" required value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="ns-phone">Mobile (optional)</Label><Input id="ns-phone" placeholder="01XXXXXXXXX" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="ns-pass">Initial password</Label><Input id="ns-pass" type="password" required minLength={8} value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /><p className="text-[11px] text-muted-foreground">Share it with the student privately; they can change it in Settings. Creating an account does not grant course access.</p></div>
        <Button type="submit" className="w-full" disabled={m.isPending}>{m.isPending ? "Creating…" : "Create account"}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
