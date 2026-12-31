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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
    <div className="v5-card mt-6 overflow-x-auto"><table className="v5-table w-full min-w-[860px] text-left"><thead><tr>{["Course","Students","Format","Price","Status","Home page","Actions"].map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>
      {!data.rows.length && <tr><td colSpan={7} className="!py-12 text-center text-muted-foreground">No matching courses. Change the filters or create a new course.</td></tr>}
      {data.rows.map((r) => {
        const st = (r as unknown as { stats?: { enrolled: number; completed: number; lessons: number } }).stats ?? { enrolled: 0, completed: 0, lessons: 0 };
        const pct = st.enrolled ? Math.round((st.completed / st.enrolled) * 100) : 0;
        const cat = categories.data?.find((c) => c.id === r["category_id"]);
        const sale = r["sale_price"] ? Number(r["sale_price"]) : 0;
        const edit = () => nav({ to: "/admin/content/courses/$id/edit", params: { id: r.id } });
        const canPublish = access.data?.permissions.includes("courses.publish");
        return <tr key={r.id}>
          <td className="max-w-[340px]"><div className="flex items-center gap-3"><button type="button" onClick={edit} className="h-12 w-[72px] shrink-0 overflow-hidden rounded-xl bg-[#F3F1FA]">{r["cover_url"] ? <img src={String(r["cover_url"])} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}</button><div className="min-w-0"><button type="button" onClick={edit} className="block max-w-full truncate text-left font-bold hover:text-[#E24E0B]">{r.title}</button><p className="mt-0.5 truncate text-xs font-semibold text-muted-foreground">{cat ? String(cat["name"]) : "No category"} · {st.lessons} lessons</p></div></div></td>
          <td><p className="font-extrabold">{st.enrolled}</p><div className="k-gr mt-1 w-24"><span className="v5-bar"><i style={{ width: `${pct}%` }} /></span></div><p className="mt-0.5 text-[11px] font-bold text-muted-foreground">{pct}% completed</p></td>
          <td className="capitalize">{r.delivery}</td>
          <td>{sale && sale < Number(r.price) ? <><span className="font-extrabold">৳{sale.toLocaleString()}</span> <span className="text-xs text-muted-foreground line-through">৳{Number(r.price).toLocaleString()}</span></> : <span className="font-extrabold">{Number(r.price) ? `৳${Number(r.price).toLocaleString()}` : "Free"}</span>}</td>
          <td><span className={`v5-pill ${r.status === "published" ? "v5-up" : r.status === "archived" ? "v5-down" : "k-am v5-soft"}`}>{r.status === "review" ? "Pending review" : String(r.status)}</span>{r.scheduled_at && <p className="mt-1 text-xs text-muted-foreground">{new Date(String(r.scheduled_at)).toLocaleString()}</p>}</td>
          <td><CourseHomePin pinned={r.is_featured} position={r.home_order} disabled={pinning.isPending || !canPublish} onSave={(pinned, position) => pinning.mutate({ id: r.id, pinned, position })} /></td>
          <td><div className="flex gap-1"><Button variant="ghost" size="icon" title="Edit course" aria-label="Edit course" onClick={edit}><Pencil /></Button><Button variant="ghost" size="icon" title="Curriculum" aria-label="Curriculum" onClick={() => nav({ to: "/admin/content/courses/$id/edit", params: { id: r.id }, search: { tab: "curriculum" } })}><ListTree /></Button><Button variant="ghost" size="icon" title="Duplicate course" aria-label="Duplicate course" disabled={duplicate.isPending} onClick={() => duplicate.mutate(r.id)}><Copy /></Button><Button variant="ghost" size="icon" title="Archive course" aria-label="Archive course" disabled={archive.isPending || r.status === "archived" || (["published","scheduled"].includes(String(r.status)) && !canPublish)} onClick={() => confirm("Archive this course? Existing enrollments and learning records will be kept.") && archive.mutate(r as Row)}><Archive /></Button><Button variant="ghost" size="icon" title="Delete course" aria-label="Delete course" disabled={deletion.isPending || !canPublish} onClick={() => confirm("Permanently delete this course and its curriculum? Courses with student or financial history cannot be deleted; archive them instead.") && deletion.mutate(r.id)}><Trash2 /></Button></div></td>
        </tr>;
      })}
    </tbody></table></div>
    <div className="mt-4 flex items-center justify-between gap-3 text-sm"><p>Page {filters.page} of {Math.max(1,Math.ceil(data.count/20))}</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={filters.page===1} onClick={() => change("page",filters.page-1)}>Previous</Button><Button variant="outline" size="sm" disabled={filters.page*20>=data.count} onClick={() => change("page",filters.page+1)}>Next</Button></div></div>
  </div>;
}