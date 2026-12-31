import { ArrowDown, ArrowUp, type LucideIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, GraduationCap, UserPlus, Users } from "lucide-react";
import { dashboardDetailsQuery } from "@/lib/admin-dashboard.functions";
import { presetRange } from "@/lib/date-range";

export type K = "or" | "pu" | "bl" | "gr" | "pk" | "am" | "rd";
export const COLORS: Record<K, string> = { or: "#FF6A1A", pu: "#6D4AF2", bl: "#2F6BFF", gr: "#16A765", pk: "#E8408A", am: "#F59E0B", rd: "#E5484D" };
export const CYCLE: K[] = ["or", "pu", "bl", "pk", "gr", "am"];

export function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2 || !values.some(v => v > 0)) return null;
  const w = 90, h = 34, mx = Math.max(...values), mn = Math.min(...values);
  const pts = values.map((v, i) => `${(i * w) / (values.length - 1)},${h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 8)}`).join(" ");
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="shrink-0"><polyline points={pts} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Delta({ value, note }: { value: number | null | undefined; note: string }) {
  if (value === undefined) return <p className="truncate text-xs font-semibold text-muted-foreground">{note}</p>;
  if (value === null) return <p className="truncate text-xs font-semibold text-muted-foreground" title="No records last month to compare with">{note}</p>;
  const up = value >= 0;
  return <div className="flex items-center gap-2"><span className={`v5-pill ${up ? "v5-up" : "v5-down"}`}>{up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}{Math.abs(value)}%</span><span className="truncate text-xs font-semibold text-muted-foreground">{note}</span></div>;
}
export function Kpi({ k, icon: Icon, label, value, change, note, series }: { k: K; icon: LucideIcon; label: string; value: string; change?: number | null | undefined; note: string; series?: number[] | undefined }) {
  return <div className={`v5-kpi k-${k} min-w-0 p-3.5 sm:p-5`}><div className="flex items-center justify-between"><span className="v5-chip h-10 w-10 sm:h-[46px] sm:w-[46px]"><Icon className="h-5 w-5 sm:h-[22px] sm:w-[22px]" /></span>{series && <span className="hidden sm:block"><Spark values={series} color={COLORS[k]} /></span>}</div><p className="mt-3 text-xs font-bold text-muted-foreground sm:mt-4 sm:text-[12.5px]">{label}</p><p className="mb-1.5 mt-0.5 break-words text-[22px] sm:mb-2 sm:text-[30px] font-extrabold leading-tight tracking-tight tabular-nums">{value}</p><Delta value={change} note={note} /></div>;
}

/** Coloured KPI strip for the Courses and Students pages (same cards as the dashboard). Hidden when the admin may not see dashboard totals. */
export function PanelKpis({ kind }: { kind: "courses" | "students" }) {
  const r = presetRange("30d");
  const { data } = useQuery(dashboardDetailsQuery(r.from, r.to));
  const st = data?.stats;
  if (!st) return null;
  const items = kind === "courses"
    ? [typeof st.totalCourses === "number" && <Kpi key="a" k="or" icon={BookOpen} label="Total courses" value={String(st.totalCourses)} note="including drafts" />,
       typeof st.activeCourses === "number" && <Kpi key="b" k="gr" icon={BookOpen} label="Published" value={String(st.activeCourses)} note="live on the website" />,
       typeof st.totalCourses === "number" && typeof st.activeCourses === "number" && <Kpi key="c" k="am" icon={BookOpen} label="Not published" value={String(Math.max(0, st.totalCourses - st.activeCourses))} note="drafts, review, archived" />,
       typeof st.enrolled === "number" && <Kpi key="d" k="pu" icon={GraduationCap} label="Enrolled students" value={String(st.enrolled)} note="active access" />]
    : [typeof st.registered === "number" && <Kpi key="a" k="pu" icon={Users} label="All students" value={st.registered.toLocaleString("en-US")} note="accounts created" />,
       typeof st.enrolled === "number" && <Kpi key="b" k="bl" icon={GraduationCap} label="Enrolled" value={String(st.enrolled)} note="active course access" />,
       typeof st.notEnrolled === "number" && <Kpi key="c" k="am" icon={Users} label="Not enrolled" value={String(st.notEnrolled)} note="no active course" />,
       typeof st.newRegistrations === "number" && <Kpi key="d" k="gr" icon={UserPlus} label="New in 30 days" value={String(st.newRegistrations)} note="registrations" />];
  const shown = items.filter(Boolean);
  return shown.length ? <div className="mb-5 mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{shown}</div> : null;
}
