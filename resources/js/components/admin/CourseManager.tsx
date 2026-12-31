import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, Copy, ListTree, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { builderCourseQuery, duplicateBuilderCourse, setCourseHomePin, type CourseFilters } from "@/lib/course-builder.functions";
import { myAccessQuery } from "@/lib/access.functions";
import { adminDelete, adminSave } from "@/lib/cms.functions";
import { PanelKpis } from "./PanelKpi";
import { CourseHomePin } from "./CourseHomePin";
import { resourceQuery, type Row } from "./ResourceManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function CourseManager({ filters }: { filters: CourseFilters }) {
  const { data } = useSuspenseQuery(builderCourseQuery(filters));
  const access = useQuery(myAccessQuery());
  const categories = useQuery(resourceQuery("course_categories"));
  const nav = useNavigate();
  const qc = useQueryClient();
  const clone = useServerFn(duplicateBuilderCourse);
  const save = useServerFn(adminSave);
  const remove = useServerFn(adminDelete);
  const pin = useServerFn(setCourseHomePin);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["public"] }); qc.invalidateQueries({ queryKey: ["me"] }); };
  const deletion = useMutation({ mutationFn: (id: string) => remove({ data: { resource: "courses", id } }), onSuccess: () => { refresh(); toast.success("Course deleted"); }, onError: (e: Error) => toast.error(e.message) });
  const pinning = useMutation({ mutationFn: (data: { id: string; pinned: boolean; position: number }) => pin({ data }), onSuccess: () => { refresh(); toast.success("Homepage order saved"); }, onError: (e: Error) => toast.error(e.message) });
  const duplicate = useMutation({ mutationFn: (id: string) => clone({ data: { id } }), onSuccess: () => { refresh(); toast.success("Course duplicated as a new draft"); }, onError: (e: Error) => toast.error(e.message) });
  const archive = useMutation({ mutationFn: (row: Row) => save({ data: { resource: "courses", id: row.id, values: { ...row, offer_ends_at: row["offer_ends_at"] ?? "", status: "archived", scheduled_at: null } } }), onSuccess: () => { refresh(); toast.success("Course archived; existing access preserved"); }, onError: (e: Error) => toast.error(e.message) });
  function change(key: keyof CourseFilters, value: string | number) { nav({ to: "/admin/content/$resource", params: { resource: "courses" }, search: { ...filters, [key]: value, page: key === "page" ? Number(value) : 1 }, replace: true }); }
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-2xl font-bold">Courses</h1><p className="text-sm text-muted-foreground">{data.count} total</p></div><Button onClick={() => nav({ to: "/admin/content/courses/new" })}><Plus />New course</Button></div>
    <PanelKpis kind="courses" />
    <div className="mt-4 grid gap-2 sm:grid-cols-4">
      <Input aria-label="Search courses" placeholder="Filter…" value={filters.search} onChange={(e) => change("search", e.target.value)} />
      {([['status','All statuses', ['draft','review','published','scheduled','unpublished','archived']], ['delivery','All formats',['recorded','live','hybrid']]] as const).map(([key,label,options]) => <Select key={key} value={filters[key]} onValueChange={(v) => change(key,v)}><SelectTrigger aria-label={label}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">{label}</SelectItem>{options.map((o) => <SelectItem key={o} value={o} className="capitalize">{o === "review" ? "Pending Review" : o}</SelectItem>)}</SelectContent></Select>)}
      <Select value={filters.category} onValueChange={(v) => change("category",v)}><SelectTrigger aria-label="Category filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categories.data?.map((r) => <SelectItem key={r.id} value={r.id}>{String(r["name"])}</SelectItem>)}</SelectContent></Select>
    </div>
    <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card"><Table><TableHeader><TableRow>{["Title","Status","Price","Delivery","Homepage pin","Actions"].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>
      {!data.rows.length && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No matching courses.</TableCell></TableRow>}
      {data.rows.map((r) => <TableRow key={r.id}><TableCell className="max-w-xs">{r.title}</TableCell><TableCell><Badge variant={r.status === "published" ? "default" : "secondary"} className="capitalize">{r.status === "review" ? "Pending Review" : r.status}</Badge>{r.scheduled_at && <p className="mt-1 text-xs text-muted-foreground">{new Date(r.scheduled_at).toLocaleString()}</p>}</TableCell><TableCell>৳{Number(r.price).toLocaleString()}</TableCell><TableCell className="capitalize">{r.delivery}</TableCell><TableCell><CourseHomePin pinned={r.is_featured} position={r.home_order} disabled={pinning.isPending || !access.data?.permissions.includes("courses.publish")} onSave={(pinned, position) => pinning.mutate({ id: r.id, pinned, position })} /></TableCell><TableCell><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" title="Edit course" aria-label="Edit course" onClick={() => nav({ to: "/admin/content/courses/$id/edit", params: { id: r.id } })}><Pencil /></Button><Button variant="ghost" size="icon" title="Curriculum (sections & lessons)" aria-label="Curriculum" onClick={() => nav({ to: "/admin/content/courses/$id/edit", params: { id: r.id }, search: { tab: "curriculum" } })}><ListTree /></Button><Button variant="ghost" size="icon" title="Duplicate course" aria-label="Duplicate course" disabled={duplicate.isPending} onClick={() => duplicate.mutate(r.id)}><Copy /></Button><Button variant="ghost" size="icon" title="Archive course" aria-label="Archive course" disabled={archive.isPending || r.status === "archived" || (["published","scheduled"].includes(r.status) && !access.data?.permissions.includes("courses.publish"))} onClick={() => confirm("Archive this course? Existing enrollments and learning records will be kept.") && archive.mutate(r as Row)}><Archive /></Button><Button variant="ghost" size="icon" title="Delete course" aria-label="Delete course" disabled={deletion.isPending || !access.data?.permissions.includes("courses.publish")} onClick={() => confirm("Permanently delete this course and its curriculum? Courses with student or financial history cannot be deleted; archive them instead.") && deletion.mutate(r.id)}><Trash2 /></Button></div></TableCell></TableRow>)}
    </TableBody></Table></div>
    <div className="mt-4 flex items-center justify-between gap-3 text-sm"><p>Page {filters.page} of {Math.max(1,Math.ceil(data.count/20))}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={filters.page===1} onClick={() => change("page",filters.page-1)}>Previous</Button><Button variant="outline" size="sm" disabled={filters.page*20>=data.count} onClick={() => change("page",filters.page+1)}>Next</Button></div></div>
  </div>;
}