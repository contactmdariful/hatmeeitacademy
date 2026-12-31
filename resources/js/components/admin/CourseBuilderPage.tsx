import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RESOURCES } from "@/lib/cms-config";
import { ResourceForm, type Row } from "./ResourceManager";
import { useState } from "react";
import { CoursePageDesigner } from "./CoursePageDesigner";
import { CurriculumEditor } from "./CurriculumEditor";

export function CourseBuilderPage({ row, initialTab = "info" }: { row: Row | null; initialTab?: "info" | "curriculum" | "design" }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"info" | "curriculum" | "design">(initialTab);
  const back = () => navigate({ to: "/admin/content/$resource", params: { resource: "courses" } });
  function saved(course: Row) {
    qc.setQueryData<Row[]>(["admin", "res", "courses"], (rows) =>
      rows?.some((item) => item.id === course.id)
        ? rows.map((item) => item.id === course.id ? course : item)
        : [...(rows ?? []), course],
    );
    if (!row) void navigate({ to: "/admin/content/courses/$id/edit", params: { id: course.id }, replace: true });
  }
  return <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-3 border-b border-border pb-5">
      <Button variant="outline" size="icon" aria-label="Back to courses" title="Back to courses" onClick={back}><ArrowLeft /></Button>
      <div className="min-w-0"><h1 className="text-2xl font-bold">{row ? "Edit course" : "New course"}</h1>{row && <p className="break-words text-sm text-muted-foreground">{String(row["title"])}</p>}</div>
    </div>
    {row && <div role="tablist" className="mt-4 flex gap-2">
      {([["info", "Course info"], ["curriculum", "Curriculum"], ["design", "Page Design"]] as const).map(([k, label]) => <Button key={k} role="tab" aria-selected={tab === k} variant={tab === k ? "default" : "outline"} className="rounded-full" onClick={() => setTab(k)}>{label}</Button>)}
    </div>}
    <div hidden={tab !== "info"}><ResourceForm key={row?.id ?? "new"} resource="courses" def={RESOURCES.courses} row={row} onDone={back} onSaved={saved} fullPage /></div>
    {row && tab === "curriculum" && <div className="mt-2"><CurriculumEditor key={row.id as string} courseId={row.id as string} /></div>}
    {row && <div hidden={tab !== "design"}><CoursePageDesigner key={row.id} row={row} /></div>}
  </div>;
}