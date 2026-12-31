import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BookOpen, GraduationCap, HandCoins, Pencil, Plus, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { mentorq, type MentorRow } from "@/lib/mentor-admin.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/mentors")({
  head: () => ({ meta: [{ title: "Mentors — Hatmee Admin" }, { name: "robots", content: "noindex" }] }),
  component: MentorsPage,
});

const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

function MentorsPage() {
  const q = useQuery(mentorq.directory());
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<MentorRow | null>(null);
  const all = q.data?.mentors ?? [];
  const money = !!q.data?.canMoney;
  const rows = all.filter((m) => `${m.name} ${m.headline} ${m.expertise}`.toLowerCase().includes(search.toLowerCase()));
  const kpis = [
    { k: "k-pu", icon: GraduationCap, label: "Mentors", v: String(all.length) },
    { k: "k-gr", icon: Users, label: "Published on website", v: String(all.filter((m) => m.published).length) },
    { k: "k-bl", icon: BookOpen, label: "Courses with a mentor", v: String(new Set(all.flatMap((m) => m.courses.map((c) => c.id))).size) },
    ...(money ? [{ k: "k-am", icon: HandCoins, label: "Payouts due", v: formatBdt(all.reduce((a, m) => a + (m.due ?? 0), 0)) }] : []),
  ];
  return <div className="max-w-[1200px] space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Mentors</h1><p className="text-sm text-muted-foreground">Profiles, assigned courses, students and earnings. Assign mentors to a course from the course’s Mentors tab.</p></div>
      <div className="flex gap-2">
        {money && <Button variant="outline" asChild><Link to="/admin/payouts"><HandCoins />Payouts &amp; terms</Link></Button>}
        <Button asChild><Link to="/admin/content/$resource/new" params={{ resource: "mentors" }}><Plus />Add mentor</Link></Button>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{kpis.map((c) => <div key={c.label} className={`v5-kpi ${c.k} p-4`}><span className="v5-chip h-10 w-10"><c.icon className="h-5 w-5" /></span><p className="mt-3 text-xs font-bold text-muted-foreground">{c.label}</p><p className="mt-0.5 text-2xl font-extrabold">{c.v}</p></div>)}</div>
    <div className="relative max-w-md"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search mentors" className="pl-9" placeholder="Search mentors…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
    <div className="v5-card overflow-x-auto"><table className="v5-table w-full min-w-[760px] text-left"><thead><tr><th>Mentor</th><th>Courses</th><th>Students</th>{money && <><th>Earned</th><th>Paid</th><th>Due</th></>}<th>Status</th></tr></thead><tbody>
      {!rows.length && <tr><td colSpan={money ? 7 : 4} className="!py-12 text-center text-muted-foreground">{q.isLoading ? "Loading…" : "No mentors yet. Use “Add mentor”."}</td></tr>}
      {rows.map((m) => <tr key={m.id} className="cursor-pointer" onClick={() => setOpen(m)}>
        <td><div className="flex items-center gap-3">{m.photo_url ? <img src={m.photo_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-[#FFF1E6] text-sm font-extrabold text-[#E24E0B]">{initials(m.name)}</span>}<div><p className="font-bold">{m.name}</p><p className="max-w-[260px] truncate text-xs text-muted-foreground">{m.headline || m.expertise}</p></div></div></td>
        <td className="font-bold">{m.courses.length}</td><td className="font-bold">{m.students}</td>
        {money && <><td className="font-bold">{formatBdt(m.earned ?? 0)}</td><td>{formatBdt(m.paid ?? 0)}</td><td className={m.due ? "font-extrabold text-[#E24E0B]" : ""}>{formatBdt(m.due ?? 0)}</td></>}
        <td><span className={`v5-pill ${m.published ? "v5-up" : "k-am v5-soft"}`}>{m.published ? "Published" : "Hidden"}</span></td>
      </tr>)}
    </tbody></table></div>
    {open && <Dialog open onOpenChange={(o) => !o && setOpen(null)}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>
        <span className="flex items-center gap-3">{open.photo_url ? <img src={open.photo_url} alt="" className="h-14 w-14 rounded-full object-cover" /> : <span className="grid h-14 w-14 place-items-center rounded-full bg-[#FFF1E6] text-lg font-extrabold text-[#E24E0B]">{initials(open.name)}</span>}<span><span className="block text-lg">{open.name}</span><span className="block text-sm font-normal text-muted-foreground">{open.headline}</span></span></span>
      </DialogTitle></DialogHeader>
      {open.expertise && <p className="text-sm"><span className="text-muted-foreground">Expertise:</span> {open.expertise}</p>}
      <div className={`grid gap-2 ${money ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2"}`}>
        {[["Courses", String(open.courses.length)], ["Students", String(open.students)], ...(money ? [["Earned", formatBdt(open.earned ?? 0)], ["Due", formatBdt(open.due ?? 0)]] : [])].map(([k, v]) => <div key={k} className="v5-soft k-or rounded-2xl p-3"><p className="text-xs font-bold text-muted-foreground">{k}</p><p className="text-lg font-extrabold">{v}</p></div>)}
      </div>
      <div><p className="mb-2 text-sm font-bold">Courses</p>
        {open.courses.length ? <ul className="divide-y divide-border rounded-xl border border-border">{open.courses.map((c) => <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span className="truncate font-semibold">{c.title}</span><span className="flex items-center gap-2"><span className={`v5-pill capitalize ${c.status === "published" ? "v5-up" : "k-am v5-soft"}`}>{c.status}</span><Link className="v5-link text-xs" to="/admin/content/courses/$id/edit" params={{ id: c.id }} search={{ tab: "curriculum" }}>Open</Link></span></li>)}</ul> : <p className="text-sm text-muted-foreground">Not assigned to any course yet.</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {money && <Button variant="outline" asChild><Link to="/admin/payouts"><HandCoins />Payouts</Link></Button>}
        <Button asChild><Link to="/admin/content/$resource/$id/edit" params={{ resource: "mentors", id: open.id }}><Pencil />Edit profile</Link></Button>
      </div>
    </DialogContent></Dialog>}
  </div>;
}
