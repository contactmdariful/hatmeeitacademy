import { FileText, PlayCircle, Lock } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LessonPreviewDialog } from "./LessonPreviewDialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { OutlineLesson, OutlineSection } from "@/lib/lms-rules";

export function CourseOutline({ outline, slug }: { outline: OutlineSection[]; slug: string }) {
  const [selected, setSelected] = useState<OutlineLesson | null>(null);
  const count = outline.reduce((n, s) => n + s.lessons.length, 0);
  const mins = outline.reduce((n, s) => n + s.lessons.reduce((m, l) => m + (l.duration_minutes ?? 0), 0), 0);
  if (!count) return <p className="text-sm text-muted-foreground">Curriculum is being prepared.</p>;
  return (
    <div>
      <p className="text-sm text-muted-foreground">
        {outline.length} modules · {count} lessons{mins ? ` · ${Math.floor(mins / 60) ? `${Math.floor(mins / 60)}h ` : ""}${mins % 60}m total` : ""}
      </p>
      <Accordion type="multiple" defaultValue={[outline[0]?.id ?? "none"]} className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
        {outline.map((s, i) => (
          <AccordionItem key={s.id ?? "none"} value={s.id ?? "none"} className="border-border last:border-b-0">
            <AccordionTrigger className="px-5 hover:no-underline">
              <span className="flex min-w-0 items-center gap-3 text-left">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{i + 1}</span>
                <span className="min-w-0"><span className="block font-semibold">{s.title}</span><span className="block text-xs font-normal text-muted-foreground">{s.lessons.length} lessons</span></span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-5">
              <ul className="space-y-1">
                {s.lessons.map((l) => (
                  <li key={l.id}>
                    <Button variant="ghost" onClick={() => setSelected(l)} className="h-auto w-full justify-start gap-3 whitespace-normal px-2 py-2 text-left text-sm font-normal">
                    {l.lesson_type === "video" ? <PlayCircle className="h-4 w-4 shrink-0 text-primary" /> : <FileText className="h-4 w-4 shrink-0 text-primary" />}
                    <span className="min-w-0 flex-1">{l.title}</span>
                    {l.is_preview ? <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Free preview</span> : <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    {l.duration_minutes ? <span className="w-12 shrink-0 text-right text-xs text-muted-foreground">{l.duration_minutes} min</span> : null}
                    </Button>
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      {selected && <LessonPreviewDialog key={selected.id} slug={slug} lesson={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
