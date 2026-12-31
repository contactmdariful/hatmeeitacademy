import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteEnrollment, grantEnrollment, lq, setEnrollmentStatus } from "@/lib/lms.functions";
import { myAccessQuery } from "@/lib/access.functions";

export const Route = createFileRoute("/_authenticated/admin/enrollments")({
  head: () => ({ meta: [{ title: "Enrollments — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage enrollments at Hatmee IT Academy." }, { property: "og:title", content: "Enrollments — Hatmee Admin" }, { property: "og:description", content: "Manage enrollments at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(lq.courseOptions()), context.queryClient.ensureQueryData(lq.enrollments())]),
  component: EnrollmentsPage,
});

function EnrollmentsPage() {
  const { data: courses } = useSuspenseQuery(lq.courseOptions());
  const { data: me } = useSuspenseQuery(myAccessQuery());
  const canManage = me.permissions.includes("enrollments.manage");
  const [filter, setFilter] = useState<string>("all");
  const list = useQuery(lq.enrollments(filter === "all" ? undefined : filter));
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "enrollments"] }); qc.invalidateQueries({ queryKey: ["admin", "audit-logs"] }); };
  const [form, setForm] = useState({ identifier: "", courseId: "", accessDays: "", note: "" });
  const grant = useServerFn(grantEnrollment);
  const setStatus = useServerFn(setEnrollmentStatus);
  const g = useMutation({
    mutationFn: () => grant({ data: { identifier: form.identifier, courseId: form.courseId, accessDays: form.accessDays ? Number(form.accessDays) : null, note: form.note } }),
    onSuccess: () => { toast.success("Access granted"); setForm({ identifier: "", courseId: form.courseId, accessDays: "", note: "" }); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const s = useMutation({
    mutationFn: (v: { id: string; status: "active" | "revoked" }) => setStatus({ data: v }),
    onSuccess: (r) => { toast.success(r.status === "active" ? "Access restored" : "Access removed"); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useServerFn(deleteEnrollment);
  const d = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => { toast.success("Enrollment deleted"); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="max-w-[1440px] space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Enrollments</h1>
        <p className="text-sm text-muted-foreground">Who has access to which course. Free courses enroll automatically; paid access can be granted here until online payment launches.</p>
      </div>
      {canManage && (
        <Card>
          <CardHeader><CardTitle className="text-base">Give a student access</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_140px_minmax(0,1fr)_auto] xl:items-end" onSubmit={(e) => { e.preventDefault(); g.mutate(); }}>
              <div className="space-y-1"><Label>Student email or mobile</Label><Input required value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} /></div>
              <div className="space-y-1"><Label>Course</Label>
                <Select value={form.courseId} onValueChange={(v) => setForm({ ...form, courseId: v })}>
                  <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
                  <SelectContent>{courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Days (optional)</Label><Input type="number" min={1} placeholder="Course default" value={form.accessDays} onChange={(e) => setForm({ ...form, accessDays: e.target.value })} /></div>
              <div className="space-y-1"><Label>Reason (required)</Label><Input required minLength={3} maxLength={500} placeholder="e.g. Paid cash 12 Oct" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
              <Button type="submit" disabled={!form.courseId || g.isPending}>{g.isPending ? "Saving…" : "Grant access"}</Button>
            </form>
          </CardContent>
        </Card>
      )}
      <Select value={filter} onValueChange={setFilter}>
        <SelectTrigger className="max-w-sm"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All courses</SelectItem>{courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
      </Select>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Course</TableHead><TableHead>Status</TableHead><TableHead>Source</TableHead><TableHead>Expires</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {(list.data ?? []).map((e: any) => (
              <TableRow key={e.id}>
                <TableCell><p className="font-medium">{e.student?.full_name || "—"}</p><p className="text-xs text-muted-foreground">{e.student?.email ?? e.student?.phone}</p></TableCell>
                <TableCell>{e.course?.title}</TableCell>
                <TableCell className="capitalize">{e.completed_at ? "completed" : e.status}</TableCell>
                <TableCell className="capitalize">{e.source}{e.note ? <p className="text-xs text-muted-foreground">{e.note}</p> : null}</TableCell>
                <TableCell>{e.expires_at ? new Date(e.expires_at).toLocaleDateString() : "Lifetime"}</TableCell>
                <TableCell className="whitespace-nowrap">{canManage && (<>
                  {e.status === "revoked"
                    ? <Button size="sm" variant="outline" onClick={() => s.mutate({ id: e.id, status: "active" })}>Restore</Button>
                    : <Button size="sm" variant="ghost" onClick={() => confirm("Remove this student's access?") && s.mutate({ id: e.id, status: "revoked" })}>Remove</Button>}
                  {(e.source === "manual" || e.source === "free") && <Button size="sm" variant="ghost" className="text-destructive" disabled={d.isPending} onClick={() => confirm("Delete this enrollment permanently?") && d.mutate(e.id)}>Delete</Button>}
                </>)}</TableCell>
              </TableRow>
            ))}
            {list.data?.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No enrollments yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
