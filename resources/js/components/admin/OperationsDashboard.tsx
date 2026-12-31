import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDown, ArrowRight, ArrowUp, BookOpen, CircleDollarSign, Clock, GraduationCap, MessageSquare, MoreVertical, RefreshCcw, Send, Star, Users, Video, Wallet, ScrollText, ShoppingCart, User, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { myAccessQuery } from "@/lib/access.functions";
import { dashboardDetailsQuery, type DashboardInsights } from "@/lib/admin-dashboard.functions";
import { activityTitle, pctChange, timeAgo } from "@/lib/admin-dashboard-rules";
import { formatBdt } from "@/lib/format";
import { presetRange, rangeLabels, validRange, type RangePreset } from "@/lib/date-range";
import { RevenueEnrollmentChart } from "./DashboardCharts";
import { COLORS, CYCLE, Kpi, type K } from "./PanelKpi";

function Card({ title, sub, to, linkLabel = "View all", action, className = "", children }: { title: string; sub?: string; to?: string | undefined; linkLabel?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={`v5-card min-w-0 ${className}`}><div className="flex items-start justify-between gap-3 px-5 pb-3 pt-5"><div className="min-w-0"><h2 className="text-base font-extrabold">{title}</h2>{sub && <p className="mt-0.5 text-xs font-semibold text-muted-foreground">{sub}</p>}</div>{action}{to && <Link to={to as any} className="v5-link shrink-0">{linkLabel}</Link>}</div>{children}</section>;
}
const dDay = (v: string) => new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
const initials = (n: string) => (n || "?").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();

function Donut({ parts, center, sub }: { parts: { v: number; c: string }[]; center: string; sub: string }) {
  const size = 150, th = 20, r = (size - th) / 2, C = 2 * Math.PI * r, total = parts.reduce((s, p) => s + p.v, 0);
  let off = 0;
  return <div className="relative shrink-0" style={{ width: size, height: size }}><svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${center} ${sub}`}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#F0EEF7" strokeWidth={th} />{total > 0 && parts.filter(p => p.v > 0).map(p => { const L = (C * p.v) / total; const el = <circle key={p.c + off} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.c} strokeWidth={th} strokeDasharray={`${Math.max(L - 3, 0.5)} ${C - L + 3}`} strokeDashoffset={-off} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />; off += L; return el; })}</svg><div className="absolute inset-0 grid place-content-center text-center"><p className="text-[26px] font-extrabold leading-none tabular-nums">{center}</p><p className="mt-1 text-[11px] font-semibold text-muted-foreground">{sub}</p></div></div>;
}
function Legend({ items }: { items: { label: string; value: number; c: string }[] }) {
  return <div className="min-w-0 flex-1">{items.map(i => <div key={i.label} className="flex items-center justify-between gap-2 py-1.5 text-sm"><span className="flex min-w-0 items-center gap-2 font-bold"><i className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: i.c }} /><span className="truncate">{i.label}</span></span><b className="tabular-nums">{i.value}</b></div>)}</div>;
}
function Attn({ k, icon: Icon, title, sub, n, to }: { k: K; icon: typeof Users; title: string; sub: string; n: number; to: string }) {
  return <Link to={to as any} className={`k-${k} flex items-center gap-3 border-t border-[#F1EFF7] px-5 py-3 transition-colors hover:bg-[#FAF9FD]`}><span className="v5-soft grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px]"><Icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold">{title}</p><p className="truncate text-xs font-semibold text-muted-foreground">{sub}</p></div><span className="v5-soft rounded-full px-3 py-1 text-[13px] font-extrabold tabular-nums">{n}</span></Link>;
}
const badgeK = (s: string): { k: K; t: string } => s === "paid" ? { k: "gr", t: "Paid" } : s === "pending" ? { k: "am", t: "Pending" } : s === "failed" || s === "cancelled" ? { k: "rd", t: s === "failed" ? "Failed" : "Cancelled" } : s === "refunded" ? { k: "bl", t: "Refunded" } : { k: "pu", t: s };

export function OperationsDashboard({ from: _from, to }: { from: string; to: string }) {
  const [preset, setPreset] = useState<RangePreset>("30d" as RangePreset);
  const [custom, setCustom] = useState({ from: _from, to });
  const range = preset === "custom" ? custom : presetRange(preset);
  return <Suspense fallback={<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="v5-card h-44 animate-pulse" />)}</div>}>
    <DashboardData from={range.from} to={range.to} preset={preset} setPreset={setPreset} custom={custom} setCustom={setCustom} />
  </Suspense>;
}

function RangeSelect({ preset, setPreset }: { preset: RangePreset; setPreset: (p: RangePreset) => void }) {
  return <Select value={preset} onValueChange={v => setPreset(v as RangePreset)}><SelectTrigger aria-label="Dashboard period" className="h-10 w-auto min-w-36 gap-2 rounded-xl bg-white text-[13px] font-bold"><SelectValue /></SelectTrigger><SelectContent>{(Object.keys(rangeLabels) as RangePreset[]).map(p => <SelectItem key={p} value={p}>{rangeLabels[p]}</SelectItem>)}</SelectContent></Select>;
}
function CustomRange({ value, onApply }: { value: { from: string; to: string }; onApply: (v: { from: string; to: string }) => void }) {
  const [d, setD] = useState(value); const ok = validRange(d.from, d.to);
  return <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); if (ok) onApply(d); }}>
    <Input type="date" aria-label="From date" className="h-9 w-36 text-xs" value={d.from} onChange={e => setD({ ...d, from: e.target.value })} />
    <Input type="date" aria-label="To date" className="h-9 w-36 text-xs" value={d.to} onChange={e => setD({ ...d, to: e.target.value })} />
    <Button type="submit" size="sm" className="h-9 text-xs" disabled={!ok}>Apply</Button>
    {!ok && <p className="w-full text-[10px] text-destructive">Start date must be on or before the end date, up to one year.</p>}
  </form>;
}

function DashboardData({ from, to, preset, setPreset, custom, setCustom }: { from: string; to: string; preset: RangePreset; setPreset: (p: RangePreset) => void; custom: { from: string; to: string }; setCustom: (v: { from: string; to: string }) => void }) {
  const { data: access } = useSuspenseQuery(myAccessQuery());
  const { data } = useSuspenseQuery(dashboardDetailsQuery(from, to));
  const perms = new Set(access.permissions);
  const st = data.stats, mc = data.month, ins: DashboardInsights = data.insights ?? {};
  const label = preset === "custom" ? `${from} → ${to}` : rangeLabels[preset];
  const name = (access.profile.full_name || "Admin").split(/\s+/)[0];
  const now = new Date();
  const hour = Number(now.toLocaleTimeString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Dhaka" }));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const enrSeries = st.enrollmentSeries?.map(r => r.count), revSeries = st.revenueSeries?.map(r => r.count);
  const kpis = [
    typeof st.registered === "number" && <Kpi key="s" k="pu" icon={Users} label="Total students" value={st.registered.toLocaleString("en-US")} change={pctChange(mc.cur.newRegistrations ?? 0, mc.prev.newRegistrations ?? 0)} note={`${st.enrolled ?? 0} enrolled`} />,
    typeof st.enrolled === "number" && <Kpi key="e" k="bl" icon={GraduationCap} label="Enrolled students" value={String(st.enrolled)} change={pctChange(mc.cur.newEnrollments ?? 0, mc.prev.newEnrollments ?? 0)} note={`${st.newEnrollments ?? 0} new · ${label}`} series={enrSeries} />,
    typeof st.activeCourses === "number" && <Kpi key="c" k="or" icon={BookOpen} label="Active courses" value={`${st.activeCourses} / ${st.totalCourses ?? st.activeCourses}`} note={`${Math.max(0, (st.totalCourses ?? 0) - st.activeCourses)} not published`} />,
    typeof st.revenue === "number" && <Kpi key="r" k="gr" icon={CircleDollarSign} label={`Revenue · ${label}`} value={formatBdt(Number(st.revenue))} change={pctChange(mc.cur.revenue ?? 0, mc.prev.revenue ?? 0)} note="vs last month" series={revSeries} />,
  ].filter(Boolean);

  const ops: Record<string, number> = ins.ops ?? {};
  const attn = [
    typeof ops["pendingRefunds"] === "number" && perms.has("payments.view") && { k: "rd" as K, icon: RefreshCcw, title: "Pending refunds", sub: "Review within 24 hours", n: ops["pendingRefunds"], to: "/admin/payments" },
    typeof ops["stalePending"] === "number" && { k: "am" as K, icon: Clock, title: "Pending payments", sub: `Waiting over 1 hour${st.pendingAmount ? ` · ${formatBdt(Number(st.pendingAmount))} in ${label}` : ""}`, n: ops["stalePending"], to: "/admin/payments" },
    typeof ops["overdueTickets"] === "number" && { k: "or" as K, icon: MessageSquare, title: "Overdue tickets", sub: `${ops["unassignedTickets"] ?? 0} unassigned · ${ops["openTickets"] ?? 0} open`, n: ops["overdueTickets"], to: "/admin/support" },
    typeof ops["failedMessages"] === "number" && { k: "pk" as K, icon: Send, title: "Failed messages", sub: "WhatsApp, SMS and email", n: ops["failedMessages"], to: "/admin/email-settings" },
    typeof st.expiringMemberships === "number" && { k: "bl" as K, icon: Star, title: "Memberships expiring", sub: "Within 7 days", n: st.expiringMemberships, to: "/admin/memberships" },
  ].filter(Boolean) as { k: K; icon: typeof Users; title: string; sub: string; n: number; to: string }[];
  const attnTotal = attn.reduce((s, a) => s + a.n, 0);

  const jr = ins.journey, pr = ins.progress;
  const stages = typeof st.registered === "number" ? [
    { l: "Registered", v: st.registered, k: "bl" as K },
    { l: "Enrolled", v: st.enrolled ?? 0, k: "or" as K },
    ...(jr ? [{ l: "Learned in last 7 days", v: jr.active7, k: "pu" as K }, { l: "Completed a course", v: jr.completedStudents, k: "gr" as K }] : []),
  ] : [];
  const os: Record<string, number> = ins.orderStatus ?? {};
  const orderParts = [{ label: "Paid", value: os["paid"] ?? 0, c: COLORS.gr }, { label: "Pending", value: os["pending"] ?? 0, c: COLORS.am }, { label: "Failed", value: (os["failed"] ?? 0) + (os["cancelled"] ?? 0), c: COLORS.rd }, { label: "Refunded", value: os["refunded"] ?? 0, c: "#4DA3FF" }];
  const orderTotal = Object.values(os).reduce((s, n) => s + n, 0);
  const actIcon = (e: string): { i: typeof Users; k: K } => e.includes("order") || e.includes("payment") ? { i: ShoppingCart, k: "or" } : e.includes("profile") ? { i: User, k: "pu" } : e.includes("course") || e.includes("lesson") ? { i: BookOpen, k: "bl" } : e.includes("enrollment") ? { i: GraduationCap, k: "gr" } : e.includes("ticket") || e.includes("contact") ? { i: MessageSquare, k: "pk" } : e.includes("testimonial") ? { i: Star, k: "am" } : { i: ScrollText, k: "or" };

  return <div className="v5-dash space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0"><p className="text-xs font-bold text-muted-foreground">{now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" })}</p><h1 className="mt-1.5 text-[26px] font-extrabold tracking-tight sm:text-[28px]">{greet}, {name} 👋</h1><p className="mt-1 text-[13px] font-semibold text-muted-foreground">Here is how Hatmee IT Academy is doing. The most important numbers come first.</p></div>
      <div className="flex flex-wrap items-center gap-2.5"><RangeSelect preset={preset} setPreset={setPreset} />{perms.has("courses.update") && <Link to="/admin/content/courses/new" className="v5-btn-primary"><Plus className="h-4 w-4" />New course</Link>}</div>
    </div>
    {preset === "custom" && <CustomRange value={custom} onApply={setCustom} />}

    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{kpis}</div>

    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      {st.revenueSeries && st.enrollmentSeries ? <Card title="Revenue and enrollments" sub={`Confirmed revenue bars and new enrollments line · ${label}`} action={<div className="hidden items-center gap-4 text-xs font-bold text-muted-foreground sm:flex"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#FF6A1A]" />Revenue</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-[3px] bg-[#6D4AF2]" />Enrollments</span></div>}>
        <div className="px-4 pb-4 sm:px-5"><div className="mb-2 flex flex-wrap items-end gap-x-6 gap-y-1"><p className="text-[28px] font-extrabold tabular-nums">{formatBdt(Number(st.revenue ?? 0))}</p><p className="pb-1.5 text-xs font-semibold text-muted-foreground">{st.newEnrollments ?? 0} new enrollments · {st.orders ?? 0} orders</p></div><RevenueEnrollmentChart revenue={st.revenueSeries} enrollments={st.enrollmentSeries} /></div>
      </Card> : <div />}
      <Card title="Needs attention" sub={attnTotal ? `${attnTotal} items open` : "Nothing is waiting"} className="overflow-hidden">
        {attn.length ? <div>{attn.map(a => <Attn key={a.title} {...a} />)}</div> : <p className="border-t border-[#F1EFF7] px-5 py-8 text-sm font-semibold text-muted-foreground">Nothing to show for your role.</p>}
      </Card>
    </div>

    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {stages.length > 0 && <Card title="Student journey" sub="From signup to completion"><div className="px-5 pb-4">{stages.map((s, i) => { const base = stages[0]!.v || 1; const p = Math.round((s.v / base) * 100); return <div key={s.l} className={`k-${s.k} py-2.5`}><div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm font-bold">{s.l}</span><span><b className="text-base font-extrabold tabular-nums">{s.v.toLocaleString("en-US")}</b>{i > 0 && <span className="ml-1.5 text-xs font-semibold text-muted-foreground">{p}%</span>}</span></div><div className="v5-bar h-3"><i style={{ width: `${Math.max(p, s.v > 0 ? 3 : 0)}%` }} /></div></div>; })}</div></Card>}
      {pr && <Card title="Course progress" sub="All active enrollments"><div className="flex items-center gap-5 px-5 pb-6"><Donut parts={[{ v: pr.completed, c: COLORS.gr }, { v: pr.inProgress, c: COLORS.pu }, { v: pr.notStarted, c: "#D9D5EA" }]} center={String(pr.completed)} sub="completed" /><Legend items={[{ label: "Completed", value: pr.completed, c: COLORS.gr }, { label: "In progress", value: pr.inProgress, c: COLORS.pu }, { label: "Not started", value: pr.notStarted, c: "#D9D5EA" }]} /></div></Card>}
      {ins.orderStatus && <Card title="Order status" sub={label}><div className="flex items-center gap-5 px-5 pb-6"><Donut parts={orderParts.map(p => ({ v: p.value, c: p.c }))} center={String(orderTotal)} sub="orders" /><Legend items={orderParts} /></div></Card>}
    </div>

    <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      {ins.courses && <Card title="Course performance" sub="Enrolled students and completion rate" to={perms.has("courses.update") ? "/admin/content/courses" : undefined} linkLabel="All courses" className="overflow-hidden"><div className="overflow-x-auto"><table className="v5-table w-full text-left"><thead><tr><th>Course</th><th>Enrolled</th><th>Completion</th><th>Price</th></tr></thead><tbody>{ins.courses.map((c, i) => { const k = CYCLE[i % CYCLE.length]!; const p = c.enrolled ? Math.round((c.completed / c.enrolled) * 100) : 0; return <tr key={c.id} className={`k-${k}`}><td><span className="flex items-center gap-3"><span className="v5-chip h-10 w-10 shrink-0"><BookOpen className="h-[18px] w-[18px]" /></span><b className="min-w-[8rem]">{c.title}</b></span></td><td className="tabular-nums">{c.enrolled}</td><td className="min-w-[9rem]"><span className="flex items-center gap-2.5"><span className="v5-bar flex-1"><i style={{ width: `${p}%` }} /></span><b className="w-9 text-right tabular-nums">{p}%</b></span></td><td className="whitespace-nowrap font-bold tabular-nums">{c.price > 0 ? formatBdt(c.price) : "Free"}</td></tr>; })}</tbody></table>{!ins.courses.length && <p className="px-5 py-8 text-sm font-semibold text-muted-foreground">No published courses yet.</p>}</div></Card>}
      {data.capabilities.classes && <Card title="Upcoming live classes" to="/admin/classroom" linkLabel="Schedule" className="overflow-hidden"><div>{data.classes.map((c: any, i: number) => { const s = new Date(c.starts_at); const e = new Date(s.getTime() + c.duration_minutes * 60000); const t = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Dhaka" }); const safe = typeof c.join_url === "string" && c.join_url.startsWith("https://"); const k = CYCLE[i % CYCLE.length]!; return <div key={c.id} className={`k-${k} flex items-center gap-3 border-t border-[#F1EFF7] px-5 py-3`}><span className="v5-soft grid h-[52px] w-[52px] shrink-0 place-content-center rounded-[14px] text-center"><span className="text-[10px] font-extrabold uppercase">{s.toLocaleDateString("en-GB", { month: "short", timeZone: "Asia/Dhaka" })}</span><span className="text-lg font-extrabold leading-none tabular-nums">{s.toLocaleDateString("en-GB", { day: "2-digit", timeZone: "Asia/Dhaka" })}</span></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold">{c.title}</p><p className="truncate text-xs font-semibold text-muted-foreground">{t(s)} - {t(e)}{c.course?.title ? ` · ${c.course.title}` : ""}</p></div>{safe ? <a href={c.join_url} target="_blank" rel="noreferrer" className="v5-btn-soft shrink-0"><Video className="h-4 w-4" />Join</a> : <Link to="/admin/classroom" className="v5-btn-soft shrink-0">Details</Link>}</div>; })}{!data.classes.length && <p className="border-t border-[#F1EFF7] px-5 py-8 text-sm font-semibold text-muted-foreground">No upcoming live classes scheduled.</p>}</div></Card>}
    </div>

    {data.capabilities.orders && <Card title="Latest orders" to="/admin/payments" linkLabel="View all orders" className="overflow-hidden"><div className="overflow-x-auto"><table className="v5-table w-full text-left"><thead><tr><th>Student</th><th>Item</th><th>Order</th><th>Amount</th><th>Status</th><th>Time</th><th /></tr></thead><tbody>{data.orders.map((o: any, i: number) => { const b = badgeK(o.status); return <tr key={o.id}><td><span className="flex items-center gap-3"><span className={`k-${CYCLE[i % CYCLE.length]} v5-chip h-[34px] w-[34px] shrink-0 rounded-full text-xs font-extrabold`}>{initials(o.student?.full_name || "?")}</span><b className="max-w-40 truncate">{o.student?.full_name || "—"}</b></span></td><td className="max-w-48 truncate">{o.item_title || "—"}</td><td className="whitespace-nowrap text-xs text-muted-foreground">{o.order_number}</td><td className="whitespace-nowrap font-bold tabular-nums">{formatBdt(Number(o.amount))}</td><td><span className={`v5-pill k-${b.k} v5-soft capitalize`}><i className="h-1.5 w-1.5 rounded-full" style={{ background: "var(--k2)" }} />{b.t}</span></td><td className="whitespace-nowrap text-xs text-muted-foreground">{timeAgo(o.created_at)}</td><td><RowMenu to="/admin/payments" /></td></tr>; })}</tbody></table>{!data.orders.length && <p className="px-5 py-8 text-sm font-semibold text-muted-foreground">No orders yet.</p>}</div></Card>}

    <div className="grid gap-5 lg:grid-cols-2">
      {data.capabilities.users && <Card title="Recent students" to={perms.has("students.view") ? "/admin/students" : undefined} className="overflow-hidden"><div className="overflow-x-auto"><table className="v5-table w-full text-left"><thead><tr><th>Student</th><th>Registered</th><th>Status</th><th /></tr></thead><tbody>{data.users.map((u, i) => <tr key={u.id}><td><span className="flex items-center gap-3"><span className={`k-${CYCLE[i % CYCLE.length]} v5-chip h-[34px] w-[34px] shrink-0 rounded-full text-xs font-extrabold`}>{initials(u.full_name)}</span><span className="min-w-0"><b className="block max-w-40 truncate">{u.full_name || "Unnamed"}</b><span className="block max-w-40 truncate text-xs text-muted-foreground">{u.email}</span></span></span></td><td className="whitespace-nowrap text-xs text-muted-foreground">{dDay(u.created_at)}</td><td><span className={`v5-pill v5-soft k-${u.status === "active" ? "gr" : "rd"} capitalize`}>{u.status}</span></td><td><RowMenu to="/admin/students/$id" params={{ id: u.id }} /></td></tr>)}</tbody></table>{!data.users.length && <p className="px-5 py-8 text-sm font-semibold text-muted-foreground">No students yet.</p>}</div></Card>}
      {data.capabilities.activity && <Card title="Recent activity" to="/admin/audit" className="overflow-hidden"><div>{data.activity.map(a => { const ic = actIcon(a.entity_type); return <div key={a.id} className={`k-${ic.k} flex items-center gap-3 border-t border-[#F1EFF7] px-5 py-3`}><span className="v5-soft grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px]"><ic.i className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold">{activityTitle(a.action, a.entity_type)}</p><p className="truncate text-xs font-semibold text-muted-foreground">{a.entity_type.replaceAll("_", " ")}</p></div><span className="shrink-0 text-[11px] font-semibold text-muted-foreground">{timeAgo(a.created_at)}</span></div>; })}{!data.activity.length && <p className="border-t border-[#F1EFF7] px-5 py-8 text-sm font-semibold text-muted-foreground">No recorded activity yet.</p>}</div></Card>}
    </div>
  </div>;
}

function RowMenu({ to, params }: { to: string; params?: Record<string, string> }) {
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Row actions"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link to={to as any} params={(params ?? {}) as any}>View</Link></DropdownMenuItem></DropdownMenuContent></DropdownMenu>;
}
