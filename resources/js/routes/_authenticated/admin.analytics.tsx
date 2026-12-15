import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { SettingsHeader } from "@/components/admin/settings/parts";
import { aq } from "@/lib/analytics.functions";

export const Route = createFileRoute("/_authenticated/admin/analytics")({
  head: () => seoHead({ title: "Learning analytics", description: "Completion, activity and drop-off.", path: "/admin/analytics", noindex: true }),
  component: Analytics,
});

const Stat = ({ label, value }: { label: string; value: string | number }) => <div className="admin-card p-4"><p className="text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></div>;

function Analytics() {
  const o = useQuery(aq.overview());
  const [cid, setCid] = useState("");
  const d = useQuery(aq.course(cid));
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Learning analytics" description="See which courses students finish, and the lesson where they stop." />
    {o.isLoading ? <Loader2 className="animate-spin" /> : <>
      <Stat label="Students who studied in the last 7 days" value={o.data?.active_students_7d ?? 0} />
      <div className="admin-card overflow-x-auto p-0"><table className="w-full text-sm"><thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="p-3">Course</th><th>Enrolled</th><th>Completed</th><th>Completion</th><th>Active 7d</th><th>Rating</th></tr></thead>
        <tbody>{o.data?.courses.map((c) => <tr key={c.id} onClick={() => setCid(c.id)} className={`cursor-pointer border-b border-border hover:bg-muted/30 ${cid === c.id ? "bg-primary-soft" : ""}`}>
          <td className="p-3 font-medium">{c.title}</td><td>{c.enrolled}</td><td>{c.completed}</td><td>{c.completion_rate}%</td><td>{c.active_7d}</td><td>{c.rating ?? "–"}</td></tr>)}</tbody></table></div>
      {!cid && <p className="text-xs text-muted-foreground">Click a course to see lesson-by-lesson drop-off.</p>}
    </>}
    {cid && (d.isLoading ? <Loader2 className="animate-spin" /> : d.data && <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4"><Stat label="Enrolled" value={d.data.enrolled} /><Stat label="Completed" value={d.data.completed} /><Stat label="No activity for 14 days" value={d.data.inactive_14d} /><Stat label="Certificates issued" value={d.data.certificates} /></div>
      <div className="admin-card space-y-2 p-4"><p className="text-sm font-semibold">Lesson completion</p>
        {d.data.lessons.map((l) => <div key={l.id} className="text-sm"><div className="flex items-center justify-between gap-2"><span className="truncate">{l.title}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{l.completed} done · {l.avg_watched !== null ? `avg watched ${l.avg_watched}% · ` : ""}{l.drop_from_prev >= 20 && <b className="text-amber-400">−{l.drop_from_prev}% vs previous</b>}</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${l.percent}%` }} /></div></div>)}
        {!d.data.lessons.length && <p className="text-xs text-muted-foreground">No published lessons.</p>}</div>
      {d.data.exams.length > 0 && <div className="admin-card p-4"><p className="mb-2 text-sm font-semibold">Exams</p>{d.data.exams.map((e, i) => <p key={i} className="text-sm">{e.title}: {e.attempts} attempts · pass rate {e.pass_rate ?? "–"}% · average score {e.avg_percent ?? "–"}%</p>)}</div>}
    </div>)}
  </div>;
}
