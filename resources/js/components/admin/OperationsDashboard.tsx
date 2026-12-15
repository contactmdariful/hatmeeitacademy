import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUp, ArrowDown, BookOpen, MoreVertical, PenSquare, Send, Settings, ShoppingCart, User, UserPlus, Users, Video, Wallet, ScrollText, MessageSquare, Star, GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { myAccessQuery } from "@/lib/access.functions";
import { dashboardDetailsQuery } from "@/lib/admin-dashboard.functions";
import { activityTitle, pctChange, timeAgo } from "@/lib/admin-dashboard-rules";
import { formatBdt } from "@/lib/format";
import { presetRange, rangeLabels, validRange, type RangePreset } from "@/lib/date-range";
import { EnrollmentChart, RevenueChart } from "./DashboardCharts";
import welcome from "@/assets/admin-welcome.jpg";

function Card({ title, to, action, className = "", children }: { title: string; to?: string | undefined; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={`admin-card min-w-0 p-4 sm:p-5 ${className}`}><div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-[17px] font-bold">{title}</h2>{action}{to && <Link to={to as any} className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary">View All<ArrowRight className="h-3.5 w-3.5" /></Link>}</div>{children}</section>;
}
const dDay = (v: string) => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
const initials = (n: string) => (n || "?").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
function Change({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <p className="mt-1 truncate text-[11px] text-muted-foreground" title="No records last month to compare with">— {label}</p>;
  const up = value >= 0;
  return <p className="mt-1 truncate text-[11px]"><span className={`inline-flex items-center gap-0.5 font-semibold ${up ? "text-success" : "text-destructive"}`}>{up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}{up ? "+" : ""}{value}%</span> <span className="text-muted-foreground">{label}</span></p>;
}

export function OperationsDashboard({ from: _from, to }: { from: string; to: string }) {
  const [preset, setPreset] = useState<RangePreset>("7d");
  const [custom, setCustom] = useState({ from: _from, to });
  const range = preset === "custom" ? custom : presetRange(preset);
  return <Suspense fallback={<div className="admin-grid">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="admin-card h-48 animate-pulse" />)}</div>}>
    <DashboardData from={range.from} to={range.to} preset={preset} setPreset={setPreset} custom={custom} setCustom={setCustom} />
  </Suspense>;
}

function RangeSelect({ preset, setPreset }: { preset: RangePreset; setPreset: (p: RangePreset) => void }) {
  return <Select value={preset} onValueChange={v => setPreset(v as RangePreset)}><SelectTrigger aria-label="Dashboard period" className="h-9 w-auto min-w-32 gap-2 rounded-lg text-xs"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(rangeLabels) as RangePreset[]).map(p => <SelectItem key={p} value={p}>{rangeLabels[p]}</SelectItem>)}</SelectContent></Select>;
}
function CustomRange({ value, onApply }: { value: { from: string; to: string }; onApply: (v: { from: string; to: string }) => void }) {
  const [d, setD] = useState(value); const ok = validRange(d.from, d.to);
  return <form className="mb-3 flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); if (ok) onApply(d); }}>
    <Input type="date" aria-label="From date" className="h-8 w-36 text-xs" value={d.from} onChange={e => setD({ ...d, from: e.target.value })} />
    <Input type="date" aria-label="To date" className="h-8 w-36 text-xs" value={d.to} onChange={e => setD({ ...d, to: e.target.value })} />
    <Button type="submit" size="sm" className="h-8 text-xs" disabled={!ok}>Apply</Button>
    {!ok && <p className="w-full text-[10px] text-destructive">Start date must be on or before the end date, up to one year.</p>}
  </form>;
}

function DashboardData({ from, to, preset, setPreset, custom, setCustom }: { from: string; to: string; preset: RangePreset; setPreset: (p: RangePreset) => void; custom: { from: string; to: string }; setCustom: (v: { from: string; to: string }) => void }) {
  const { data: access } = useSuspenseQuery(myAccessQuery());
  const { data } = useSuspenseQuery(dashboardDetailsQuery(from, to));
  const perms = new Set(access.permissions);
  const st = data.stats, mc = data.month;
  const label = preset === "custom" ? `${from} → ${to}` : rangeLabels[preset];
  const name = access.profile.full_name || "Admin";
  const now = new Date();
  const kpis = [
    typeof st.registered === "number" && { tile: "tile-orange", icon: Users, value: String(st.registered), label: "Total Students", change: pctChange(mc.cur.newRegistrations ?? 0, mc.prev.newRegistrations ?? 0), changeLabel: "from last month", extra: `${st.enrolled} enrolled · ${st.notEnrolled} not enrolled` },
    typeof st.activeCourses === "number" && { tile: "tile-purple", icon: BookOpen, value: String(st.activeCourses), label: "Active Courses", change: undefined, changeLabel: "", extra: `${st.totalCourses} total incl. drafts` },
    typeof st.orders === "number" && { tile: "tile-green", icon: ShoppingCart, value: String(st.orders), label: "Total Orders", change: pctChange(mc.cur.orders ?? 0, mc.prev.orders ?? 0), changeLabel: "from last month", extra: `${label} · ${st.pendingPayments} pending payment` },
    typeof st.revenue === "number" && { tile: "tile-orange", icon: Wallet, value: formatBdt(Number(st.revenue)), label: "Confirmed Revenue", change: pctChange(mc.cur.revenue ?? 0, mc.prev.revenue ?? 0), changeLabel: "from last month", extra: `${label}${typeof st.activeMemberships === "number" ? ` · ${st.activeMemberships} active memberships` : ""}` },
  ].filter(Boolean) as { tile: string; icon: typeof Users; value: string; label: string; change: number | null | undefined; changeLabel: string; extra: string }[];
  const quick = [
    { label: "Add New Course", icon: BookOpen, to: "/admin/content/courses/new", perm: "courses.update" },
    { label: "Create Live Class", icon: Video, to: "/admin/classroom", perm: "learning.announce" },
    { label: "Add Student", icon: UserPlus, to: "/admin/students", perm: "students.manage" },
    { label: "Manage Orders", icon: ShoppingCart, to: "/admin/payments", perm: "payments.view" },
    { label: "Create Blog Post", icon: PenSquare, to: "/admin/content/$resource", params: { resource: "blog_posts" }, perm: "cms.edit" },
    { label: "Send Notification", icon: Send, to: "/admin/email-settings", perm: "settings.manage" },
  ].filter(q => perms.has(q.perm));
  const actIcon = (e: string) => e.includes("order") || e.includes("payment") ? { i: ShoppingCart, t: "tile-orange" } : e.includes("profile") ? { i: User, t: "tile-purple" } : e.includes("course") || e.includes("lesson") ? { i: BookOpen, t: "tile-orange" } : e.includes("enrollment") ? { i: GraduationCap, t: "tile-green" } : e.includes("ticket") || e.includes("contact") ? { i: MessageSquare, t: "tile-purple" } : e.includes("testimonial") ? { i: Star, t: "tile-orange" } : { i: ScrollText, t: "tile-orange" };

  return <div className="admin-grid">
    <section className="admin-banner area-banner relative isolate min-h-52 overflow-hidden">
      <img src={welcome} width={1536} height={640} alt="" className="absolute inset-y-0 right-0 -z-10 hidden h-full w-auto max-w-[62%] object-cover sm:block object-right" style={{ maskImage: "linear-gradient(to right, transparent, black 35%)", WebkitMaskImage: "linear-gradient(to right, transparent, black 35%)" }} />
      <div className="p-6 sm:max-w-[60%] sm:p-8 lg:p-10"><p className="text-2xl font-semibold text-muted-foreground sm:text-[28px]">Welcome back,</p><h1 className="text-3xl font-extrabold leading-tight sm:text-[44px]">{name}<span className="text-primary">!</span></h1><p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">Here's what's happening with your academy today. Manage courses, students and grow bigger.</p></div>
      <div className="admin-glass-date absolute right-4 top-4 hidden px-4 py-3 sm:block"><p className="text-xs text-muted-foreground">Today</p><p className="text-lg font-bold">{now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" })}</p><p className="text-xs text-muted-foreground">{now.toLocaleDateString("en-GB", { weekday: "long", timeZone: "Asia/Dhaka" })}</p></div>
    </section>

    <div className="area-kpi grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">{kpis.map(k => <div key={k.label} className="admin-card admin-stat flex min-w-0 gap-4 p-4"><span className={`admin-tile ${k.tile} h-12 w-12 shrink-0`}><k.icon className="h-6 w-6" /></span><div className="min-w-0"><p className="break-words text-[22px] font-bold leading-tight tabular-nums">{k.value}</p><p className="text-xs text-muted-foreground">{k.label}</p>{k.change !== undefined && <Change value={k.change} label={k.changeLabel} />}<p className="mt-0.5 truncate text-[10px] text-muted-foreground" title={k.extra}>{k.extra}</p></div></div>)}</div>

    {st.enrollmentSeries && <Card className="area-enr" title="Enrollment Overview" action={<RangeSelect preset={preset} setPreset={setPreset} />}>
      {preset === "custom" && <CustomRange value={custom} onApply={setCustom} />}
      <div className="flex items-end gap-3"><p className="text-[28px] font-bold tabular-nums">{st.newEnrollments ?? 0}</p><Change value={pctChange(mc.cur.newEnrollments ?? 0, mc.prev.newEnrollments ?? 0)} label="vs last month" /></div>
      <p className="mb-3 text-xs text-muted-foreground">New Enrollments · {label}</p><EnrollmentChart rows={st.enrollmentSeries} />
    </Card>}
    {st.revenueSeries && <Card className="area-rev" title="Revenue Overview" action={<RangeSelect preset={preset} setPreset={setPreset} />}>
      {preset === "custom" && <CustomRange value={custom} onApply={setCustom} />}
      <div className="flex items-end gap-3"><p className="text-[28px] font-bold tabular-nums">{formatBdt(Number(st.revenue ?? 0))}</p><Change value={pctChange(mc.cur.revenue ?? 0, mc.prev.revenue ?? 0)} label="vs last month" /></div>
      <p className="mb-3 text-xs text-muted-foreground">Confirmed Revenue · gateway-verified, by payment date</p><RevenueChart rows={st.revenueSeries} />
    </Card>}

    {data.capabilities.activity && <Card className="area-act" title="Recent Activities" to="/admin/audit"><div className="space-y-1">{data.activity.map(a => { const ic = actIcon(a.entity_type); return <div key={a.id} className="flex items-center gap-3 py-2"><span className={`admin-tile ${ic.t} h-10 w-10 shrink-0 rounded-full`}><ic.i className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{activityTitle(a.action, a.entity_type)}</p><p className="truncate text-xs text-muted-foreground">{a.entity_type.replaceAll("_", " ")}</p></div><span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(a.created_at)}</span></div>; })}{!data.activity.length && <p className="py-7 text-xs text-muted-foreground">No recorded activity yet.</p>}</div></Card>}

    {data.capabilities.classes && <Card className="area-live" title="Upcoming Live Classes" to="/admin/classroom"><div className="divide-y divide-border">{data.classes.map((c: any) => { const s = new Date(c.starts_at); const e = new Date(s.getTime() + c.duration_minutes * 60000); const t = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" }); const safe = typeof c.join_url === "string" && c.join_url.startsWith("https://"); return <div key={c.id} className="flex items-center gap-3 py-3"><span className="admin-glass-date grid h-14 w-14 shrink-0 place-items-center text-center"><span className="text-xl font-bold leading-none">{s.toLocaleDateString("en-GB", { day: "2-digit", timeZone: "Asia/Dhaka" })}</span><span className="text-[10px] uppercase">{s.toLocaleDateString("en-GB", { month: "short", timeZone: "Asia/Dhaka" })}</span></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{c.title}</p><p className="text-xs text-muted-foreground">{t(s)} - {t(e)}</p><p className="truncate text-xs text-muted-foreground">{c.course?.title}</p></div>{safe ? <Button asChild size="sm" variant="outline" className="shrink-0 border-primary text-primary"><a href={c.join_url} target="_blank" rel="noreferrer"><Video className="h-4 w-4" />Join Class</a></Button> : <Button asChild size="sm" variant="outline" className="shrink-0"><Link to="/admin/classroom">View Details</Link></Button>}</div>; })}{!data.classes.length && <p className="py-7 text-xs text-muted-foreground">No upcoming live classes scheduled.</p>}</div></Card>}

    {data.capabilities.users && <Card className="area-stu" title="Recent Students" to={perms.has("students.view") ? "/admin/students" : undefined}><div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th className="px-2">Student</th><th className="px-2">Email</th><th className="px-2">Registered</th><th className="px-2">Status</th><th /></tr></thead><tbody>{data.users.map(u => <tr key={u.id}><td className="px-2"><span className="flex items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary-soft text-[11px] font-bold text-primary">{initials(u.full_name)}</span><span className="max-w-28 truncate text-xs font-medium">{u.full_name || "Unnamed"}</span></span></td><td className="max-w-36 truncate px-2 text-xs text-muted-foreground">{u.email}</td><td className="whitespace-nowrap px-2 text-xs text-muted-foreground">{dDay(u.created_at)}</td><td className="px-2"><span className={`rounded-md border px-2 py-0.5 text-[11px] capitalize ${u.status === "active" ? "border-success/40 bg-success/10 text-success" : "border-destructive/40 text-destructive"}`}>{u.status}</span></td><td><RowMenu to="/admin/students/$id" params={{ id: u.id }} /></td></tr>)}</tbody></table>{!data.users.length && <p className="py-8 text-xs text-muted-foreground">No students yet.</p>}</div></Card>}

    {data.capabilities.orders && <Card className="area-ord" title="Latest Orders" to="/admin/payments"><div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th className="px-2">Order ID</th><th className="px-2">Student</th><th className="px-2">Amount</th><th className="px-2">Status</th><th /></tr></thead><tbody>{data.orders.map((o: any) => <tr key={o.id}><td className="whitespace-nowrap px-2 text-xs">{o.order_number}</td><td className="max-w-28 truncate px-2 text-xs">{o.student?.full_name || "—"}</td><td className="whitespace-nowrap px-2 text-xs tabular-nums">{formatBdt(Number(o.amount))}</td><td className="px-2"><span className={`rounded-md border px-2 py-0.5 text-[11px] capitalize ${o.status === "paid" ? "border-success/40 bg-success/10 text-success" : o.status === "pending" ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}>{o.status === "paid" ? "Completed" : o.status}</span></td><td><RowMenu to="/admin/payments" /></td></tr>)}</tbody></table>{!data.orders.length && <p className="py-8 text-xs text-muted-foreground">No orders yet.</p>}</div></Card>}

    {quick.length > 0 && <Card className="area-quick" title="Quick Actions" action={perms.has("settings.manage") ? <Link to="/admin/settings" aria-label="Settings" className="text-muted-foreground"><Settings className="h-5 w-5" /></Link> : undefined}><div className="grid grid-cols-2 gap-3">{quick.map((q, i) => <Link key={q.label} to={q.to as any} params={(q.params ?? {}) as any} className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card/60 px-2 py-3 text-center text-xs font-medium transition-colors hover:border-primary ${i === 0 ? "admin-quick-primary" : ""}`}><q.icon className="h-6 w-6 text-foreground" />{q.label}</Link>)}</div></Card>}
  </div>;
}

function RowMenu({ to, params }: { to: string; params?: Record<string, string> }) {
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Row actions"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link to={to as any} params={(params ?? {}) as any}>View</Link></DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
}
