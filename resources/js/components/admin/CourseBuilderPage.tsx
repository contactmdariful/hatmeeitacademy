import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RESOURCES } from "@/lib/cms-config";
import { ResourceForm, type Row } from "./ResourceManager";
import { CoursePageDesigner } from "./CoursePageDesigner";
import { EnrollmentsPanel } from "./EnrollmentsPanel";
import { BatchesPanel } from "./BatchesPanel";
import { ReviewsPanel } from "./ReviewsPanel";
import { GradingPanel } from "./GradingPanel";

export function CourseBuilderPage({ row, initialTab = "info" }: { row: Row | null; initialTab?: "info" | "curriculum" | "design" | "students" | "batches" }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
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
    <ResourceForm key={row?.id ?? "new"} resource="courses" def={RESOURCES.courses} row={row} onDone={back} onSaved={saved} fullPage initialStep={initialTab === "info" ? "information" : initialTab} extraTabs={row ? [{ id: "students", label: "Students", content: <EnrollmentsPanel key={row.id as string} courseId={row.id as string} /> }, { id: "assignments", label: "Assignments", content: <GradingPanel key={row.id as string} courseId={row.id as string} /> }, { id: "reviews", label: "Reviews", content: <ReviewsPanel key={row.id as string} courseId={row.id as string} /> }, ...(String(row["delivery"] ?? "recorded") !== "recorded" ? [{ id: "batches", label: "Batches", content: <BatchesPanel key={row.id as string} courseId={row.id as string} /> }] : [])] : undefined} extraTab={row ? { id: "design", label: "Page design", content: <CoursePageDesigner key={row.id as string} row={row} /> } : undefined} />
  </div>;
}