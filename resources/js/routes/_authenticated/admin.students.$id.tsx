import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { deleteStudent, setStudentEmail, setStudentPassword, setStudentStatus, studentQuery, updateStudent } from "@/lib/students.functions";
import { deleteEnrollment, grantEnrollment, lq, setEnrollmentStatus } from "@/lib/lms.functions";
import { enrollmentAccess } from "@/lib/student-admin-rules";
import { formatBdt } from "@/lib/format";
import { impersonateStart } from "@/lib/security.functions";
import { sendWhatsappNotice } from "@/lib/whatsapp.functions";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/students/$id")({
  head: () => ({ meta: [{ title: "Student details — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Student profile, access and history." }, { property: "og:title", content: "Student details — Hatmee Admin" }, { property: "og:description", content: "Student profile, access and history." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(studentQuery(params.id)),
  errorComponent: ({ error }) => <div className="space-y-3"><p className="text-sm">{(error as Error).message}</p><Button asChild variant="outline" size="sm"><Link to="/admin/students">Back to students</Link></Button></div>,
  component: StudentPage,
});
const day = (v: string | null) => v ? new Date(v).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : "—";
const tone = { active: "text-success", expired: "text-muted-foreground", revoked: "text-destructive", pending: "text-primary" } as const;

function StudentPage() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(studentQuery(id));
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "students"] }); qc.invalidateQueries({ queryKey: ["admin", "enrollments"] }); qc.invalidateQueries({ queryKey: ["admin", "dashboard-details"] }); qc.invalidateQueries({ queryKey: ["admin", "audit-logs"] }); };
  const p = data.profile;
  return <div className="max-w-5xl space-y-5">
    <Button asChild variant="ghost" size="sm" className="px-0"><Link to="/admin/students"><ArrowLeft className="h-4 w-4" />All students</Link></Button>
    <div className="flex flex-wrap items-center gap-3"><h1 className="text-2xl font-bold">{p.full_name || "Unnamed student"}</h1><Badge variant="outline" className={p.status === "active" ? "text-success" : "text-destructive"}>Account: {p.status}</Badge><Badge variant="outline">{data.enrollments.some(e => enrollmentAccess(e) === "active") ? "Enrolled" : "Not enrolled"}</Badge>{p.status === "active" && <Button size="sm" variant="outline" onClick={async () => { if (!confirm("View the site as this student? This is recorded in the audit log.")) return; try { await impersonateStart(id); window.location.href = "/dashboard"; } catch (e) { toast.error((e as Error).message); } }}>View as student</Button>}</div>
    <p className="text-sm text-muted-foreground">{p.email}{p.phone ? ` · ${p.phone}` : ""} · Registered {day(p.created_at)}</p>
    <div className="grid gap-4 lg:grid-cols-2">
      {data.canManage && <Profile id={id} name={p.full_name} phone={p.phone ?? ""} onDone={refresh} />}
      {data.canManage && <Status id={id} status={p.status} onDone={refresh} />}
      {data.canManage && <Login id={id} email={p.email ?? ""} onDone={refresh} />}
      {data.canManage && p.phone && <Notice id={id} phone={p.phone} />}
    </div>
    <Card><CardHeader><CardTitle className="text-base">Course access</CardTitle></CardHeader><CardContent className="space-y-4">
      {data.canGrant && <Grant identifier={p.email || p.phone || ""} onDone={refresh} />}
      <Access rows={data.enrollments} canGrant={data.canGrant} onDone={refresh} />
    </CardContent></Card>
    {data.orders && <Card><CardHeader><CardTitle className="text-base">Orders</CardTitle></CardHeader><CardContent>{data.orders.length ? <ul className="divide-y divide-border text-sm">{data.orders.map(o => <li key={o.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{o.order_number} · {o.item_title}</span><span className="text-xs">{formatBdt(Number(o.amount))} · <Badge variant="outline">{o.status}</Badge> · {day(o.created_at)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No orders. Payment status is tracked separately from enrollment.</p>}</CardContent></Card>}
    <Card><CardHeader><CardTitle className="text-base">Certificates</CardTitle></CardHeader><CardContent>{data.certificates.length ? <ul className="text-sm">{data.certificates.map(c => <li key={c.code}>{c.course_title} · {c.code} · {day(c.issued_at)}{c.revoked ? " · revoked" : ""}</li>)}</ul> : <p className="text-sm text-muted-foreground">No certificates issued.</p>}</CardContent></Card>
    {data.audit && <Card><CardHeader><CardTitle className="text-base">Account history</CardTitle></CardHeader><CardContent>{data.audit.length ? <ul className="divide-y divide-border text-xs">{data.audit.map(a => <li key={a.id} className="py-2"><span className="font-medium">{a.action.replaceAll(".", " ")}</span> · {a.actor ?? "System"} · {day(a.created_at)}{a.details?.reason ? <p className="text-muted-foreground">Reason: {a.details.reason}</p> : null}</li>)}</ul> : <p className="text-sm text-muted-foreground">No recorded staff actions.</p>}</CardContent></Card>}
    {data.canManage && <DeleteStudent id={id} name={p.full_name || p.email || "this student"} />}
  </div>;
}

function Login({ id, email, onDone }: { id: string; email: string; onDone: () => void }) {
  const [mail, setMail] = useState(email);
  const [pw, setPw] = useState("");
  const saveMail = useServerFn(setStudentEmail);
  const savePw = useServerFn(setStudentPassword);
  const em = useMutation({ mutationFn: () => saveMail({ data: { id, email: mail } }), onSuccess: () => { toast.success("Email updated"); onDone(); }, onError: (e: Error) => toast.error(e.message.startsWith("[") ? "Enter a valid email." : e.message) });
  const pm = useMutation({ mutationFn: () => savePw({ data: { id, password: pw } }), onSuccess: () => { navigator.clipboard?.writeText(pw).catch(() => {}); toast.success("New password set and copied — share it with the student"); setPw(""); onDone(); }, onError: (e: Error) => toast.error(e.message.startsWith("[") ? "Password must be at least 8 characters." : e.message) });
  const gen = () => setPw(Array.from(crypto.getRandomValues(new Uint8Array(10)), b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join(""));
  return <Card className="lg:col-span-2"><CardHeader><CardTitle className="text-base">Sign-in details</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); em.mutate(); }}><Label htmlFor="sl-mail">Login email</Label><Input id="sl-mail" type="email" required value={mail} onChange={e => setMail(e.target.value)} /><Button type="submit" variant="outline" disabled={em.isPending || mail.trim().toLowerCase() === email}>{em.isPending ? "Saving…" : "Change email"}</Button></form>
    <form className="space-y-2" onSubmit={e => { e.preventDefault(); pm.mutate(); }}><Label htmlFor="sl-pw">Set a new password</Label><div className="flex gap-2"><Input id="sl-pw" minLength={8} maxLength={72} value={pw} onChange={e => setPw(e.target.value)} placeholder="At least 8 characters" /><Button type="button" variant="ghost" onClick={gen}>Generate</Button></div><Button type="submit" disabled={pw.length < 8 || pm.isPending}>{pm.isPending ? "Saving…" : "Set password"}</Button><p className="text-xs text-muted-foreground">Use when a student cannot reset it themselves. Works immediately.</p></form>
  </CardContent></Card>;
}

function Notice({ id, phone }: { id: string; phone: string }) {
  const [text, setText] = useState("");
  const m = useMutation({ mutationFn: () => sendWhatsappNotice(id, text), onSuccess: () => { toast.success("Message sent on WhatsApp"); setText(""); }, onError: (e: Error) => toast.error(e.message) });
  return <Card className="lg:col-span-2"><CardHeader><CardTitle className="text-base">Send a WhatsApp message</CardTitle></CardHeader><CardContent>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); m.mutate(); }}>
      <Textarea aria-label="WhatsApp message" rows={4} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder={`Write a message to ${phone}`} />
      <Button type="submit" disabled={m.isPending || !text.trim()}>{m.isPending ? "Sending…" : "Send on WhatsApp"}</Button>
    </form>
  </CardContent></Card>;
}

function DeleteStudent({ id, name }: { id: string; name: string }) {
  const [reason, setReason] = useState("");
  const del = useServerFn(deleteStudent);
  const nav = useNavigate();
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: () => del({ data: { id, reason } }), onSuccess: () => { toast.success("Student deleted"); qc.invalidateQueries({ queryKey: ["admin"] }); nav({ to: "/admin/students" }); }, onError: (e: Error) => toast.error(e.message) });
  return <Card className="border-destructive/40"><CardHeader><CardTitle className="text-base text-destructive">Delete account</CardTitle></CardHeader><CardContent className="space-y-3">
    <p className="text-xs text-muted-foreground">Permanently removes the account, course access and unpaid checkouts. Students with paid orders or certificates cannot be deleted — suspend them instead.</p>
    <div className="space-y-1"><Label htmlFor="del-reason">Reason (required)</Label><Input id="del-reason" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></div>
    <AlertDialog><AlertDialogTrigger asChild><Button variant="destructive" disabled={reason.trim().length < 3 || m.isPending}>{m.isPending ? "Deleting…" : "Delete student"}</Button></AlertDialogTrigger>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete {name} permanently?</AlertDialogTitle><AlertDialogDescription>This cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => m.mutate()}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </CardContent></Card>;
}

function Profile({ id, name, phone, onDone }: { id: string; name: string; phone: string; onDone: () => void }) {
  const [f, setF] = useState({ fullName: name, phone });
  const save = useServerFn(updateStudent);
  const m = useMutation({ mutationFn: () => save({ data: { id, ...f } }), onSuccess: () => { toast.success("Profile saved"); onDone(); }, onError: (e: Error) => toast.error(e.message.startsWith("[") ? "Check the name and mobile number." : e.message) });
  return <Card><CardHeader><CardTitle className="text-base">Profile</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={e => { e.preventDefault(); m.mutate(); }}>
    <div className="space-y-1"><Label htmlFor="sp-name">Full name</Label><Input id="sp-name" required minLength={2} value={f.fullName} onChange={e => setF({ ...f, fullName: e.target.value })} /></div>
    <div className="space-y-1"><Label htmlFor="sp-phone">Mobile</Label><Input id="sp-phone" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></div>
    <Button type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save profile"}</Button>
  </form></CardContent></Card>;
}

function Status({ id, status, onDone }: { id: string; status: string; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const set = useServerFn(setStudentStatus);
  const next = status === "active" ? "suspended" : "active";
  const m = useMutation({ mutationFn: () => set({ data: { id, status: next, reason } }), onSuccess: () => { toast.success(next === "suspended" ? "Account suspended" : "Account reactivated"); setReason(""); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  return <Card><CardHeader><CardTitle className="text-base">Account status</CardTitle></CardHeader><CardContent className="space-y-3">
    <p className="text-xs text-muted-foreground">Suspension blocks sign-in only. It does not delete orders or course access records.</p>
    <div className="space-y-1"><Label htmlFor="st-reason">Reason (required)</Label><Input id="st-reason" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></div>
    <AlertDialog><AlertDialogTrigger asChild><Button variant={next === "suspended" ? "destructive" : "default"} disabled={reason.trim().length < 3 || m.isPending}>{next === "suspended" ? "Suspend account" : "Reactivate account"}</Button></AlertDialogTrigger>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{next === "suspended" ? "Suspend this student?" : "Reactivate this student?"}</AlertDialogTitle><AlertDialogDescription>{next === "suspended" ? "They will be signed out and unable to sign in until reactivated." : "They will be able to sign in again."}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => m.mutate()}>Confirm</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </CardContent></Card>;
}

function Grant({ identifier, onDone }: { identifier: string; onDone: () => void }) {
  const { data: courses } = useSuspenseQuery(lq.courseOptions());
  const [f, setF] = useState({ courseId: "", accessDays: "", note: "" });
  const grant = useServerFn(grantEnrollment);
  const m = useMutation({ mutationFn: () => grant({ data: { identifier, courseId: f.courseId, accessDays: f.accessDays ? Number(f.accessDays) : null, note: f.note } }), onSuccess: () => { toast.success("Course access granted"); setF({ courseId: "", accessDays: "", note: "" }); onDone(); }, onError: (e: Error) => toast.error(e.message.startsWith("[") ? "Enter a reason of at least 3 characters." : e.message) });
  return <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px_minmax(0,1fr)_auto] sm:items-end" onSubmit={e => { e.preventDefault(); m.mutate(); }}>
    <div className="space-y-1"><Label>Course</Label><Select value={f.courseId} onValueChange={v => setF({ ...f, courseId: v })}><SelectTrigger aria-label="Course"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent>{courses.map(c => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent></Select></div>
    <div className="space-y-1"><Label htmlFor="g-days">Days</Label><Input id="g-days" type="number" min={1} max={3650} placeholder="Default" value={f.accessDays} onChange={e => setF({ ...f, accessDays: e.target.value })} /></div>
    <div className="space-y-1"><Label htmlFor="g-note">Reason (required)</Label><Input id="g-note" required minLength={3} maxLength={500} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></div>
    <Button type="submit" disabled={!f.courseId || f.note.trim().length < 3 || m.isPending}>{m.isPending ? "Granting…" : "Grant access"}</Button>
  </form>;
}

function Access({ rows, canGrant, onDone }: { rows: any[]; canGrant: boolean; onDone: () => void }) {
  const set = useServerFn(setEnrollmentStatus);
  const m = useMutation({ mutationFn: (v: { id: string; status: "active" | "revoked" }) => set({ data: v }), onSuccess: r => { toast.success(r.status === "active" ? "Access restored" : "Access revoked"); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  const drop = useServerFn(deleteEnrollment);
  const c = useMutation({ mutationFn: (id: string) => drop({ data: { id } }), onSuccess: () => { toast.success("Enrollment cancelled"); onDone(); }, onError: (e: Error) => toast.error(e.message) });
  if (!rows.length) return <p className="text-sm text-muted-foreground">No course access. Registration alone never grants a course.</p>;
  return <ul className="divide-y divide-border text-sm">{rows.map(e => { const st = enrollmentAccess(e); return <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
    <div className="min-w-0"><p className="font-medium">{e.course?.title}</p><p className="text-xs text-muted-foreground">Source: {e.source}{e.grantedBy ? ` by ${e.grantedBy}` : ""} · from {day(e.created_at)} · expires {e.expires_at ? day(e.expires_at) : "never"} · {e.lessonsDone} lessons done{e.completed_at ? " · completed" : ""}</p>{e.note && <p className="text-xs text-muted-foreground">Note: {e.note}</p>}</div>
    <div className="flex items-center gap-2"><Badge variant="outline" className={tone[st]}>{st}</Badge>{canGrant && (e.status === "revoked" ? <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, status: "active" })}>Restore</Button> :
      <AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={m.isPending}>Revoke</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Revoke access to {e.course?.title}?</AlertDialogTitle><AlertDialogDescription>The student loses access immediately. Progress and orders are kept.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => m.mutate({ id: e.id, status: "revoked" })}>Revoke</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>)}
      {canGrant && e.source !== "payment" && <AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="ghost" className="text-destructive" disabled={c.isPending}>Cancel</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancel this enrollment?</AlertDialogTitle><AlertDialogDescription>The manual enrollment record for {e.course?.title} is removed. You can grant it again later.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep</AlertDialogCancel><AlertDialogAction onClick={() => c.mutate(e.id)}>Cancel enrollment</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}</div>
  </li>; })}</ul>;
}
