import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { controlWhatsappBulk, startWhatsappBulk, whatsappBulkCount, whatsappBulkQuery, type WaAudience, type WaCampaign } from "@/lib/whatsapp.functions";

const DEFAULT_TEXT = `আসসালামু আলাইকুম {{name}},

{{site_name}}-এর website-এ আপনার account তৈরি করা হয়েছে। 🎉

Login করুন: {{login_url}}
আপনার email: {{email}}

Password জানা না থাকলে এখান থেকে নতুন password দিন: {{site_url}}/forgot-password

— {{site_name}}`;

const span = (seconds: number) => {
  const m = Math.ceil(seconds / 60);
  return m < 60 ? `about ${m} min` : `about ${Math.floor(m / 60)} hr ${m % 60} min`;
};

export function WhatsAppBulk({ dailyLimit }: { dailyLimit: number }) {
  const q = useQuery({ ...whatsappBulkQuery(), refetchInterval: 5_000 });
  if (q.isError) return <p className="text-sm">{(q.error as Error).message}</p>;
  if (!q.data) return null;
  const c = q.data.campaign;
  const active = c && ["scheduled", "running", "paused"].includes(c.status);
  return <Card><CardHeader><CardTitle className="text-base">Message many students</CardTitle></CardHeader><CardContent className="space-y-5">
    {c && <Progress c={c} />}
    {!active && <Form courses={q.data.courses} dailyLimit={dailyLimit} />}
  </CardContent></Card>;
}

function Progress({ c }: { c: WaCampaign }) {
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: (a: "pause" | "resume" | "cancel") => controlWhatsappBulk(c.id, a), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "whatsapp", "bulk"] }), onError: (e: Error) => toast.error(e.message) });
  const notes: Record<string, string> = { daily_limit: "Today's message limit is reached. It continues tomorrow morning.", not_connected: "WhatsApp is not connected. It continues by itself once connected.", too_many_failures: "Paused because several messages in a row failed. Check your WhatsApp before resuming." };
  const title = { scheduled: new Date(c.startAt) > new Date() ? `Starts ${new Date(c.startAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : "Starting within a minute", running: "Sending…", paused: "Paused", done: "Last message: finished", cancelled: "Last message: cancelled" }[c.status];
  const handled = c.total - c.waiting;
  const active = ["scheduled", "running", "paused"].includes(c.status);
  return <div className="space-y-3 rounded-lg border border-border p-4" data-testid="bulk-progress">
    <div className="flex items-center justify-between gap-2 text-sm"><b>{title}</b><span>{handled} / {c.total}</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${c.total ? (handled * 100) / c.total : 0}%` }} /></div>
    <p className="text-xs text-muted-foreground">Sent {c.sent} · Not on WhatsApp {c.noWhatsapp} · Failed {c.failed} · Waiting {c.waiting}{c.status === "running" && c.waiting > 0 ? ` · ${span(c.waiting * c.gap)} left` : ""}</p>
    {c.note && notes[c.note] && <p className="text-xs text-destructive">{notes[c.note]}</p>}
    {active && <div className="flex gap-2">
      {c.status === "paused" ? <Button size="sm" disabled={m.isPending} onClick={() => m.mutate("resume")}>Resume</Button> : <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate("pause")}>Pause</Button>}
      <AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={m.isPending}>Cancel</Button></AlertDialogTrigger>
        <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Cancel this message?</AlertDialogTitle><AlertDialogDescription>Messages already sent stay sent. The {c.waiting} waiting will not go out.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep sending</AlertDialogCancel><AlertDialogAction onClick={() => m.mutate("cancel")}>Cancel message</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </div>}
  </div>;
}

function Form({ courses, dailyLimit }: { courses: { id: string; title: string }[]; dailyLimit: number }) {
  const qc = useQueryClient();
  const [a, setA] = useState<WaAudience>({ audience: "imported", courseId: "", neverSignedIn: false });
  const [text, setText] = useState(DEFAULT_TEXT);
  const [gap, setGap] = useState(30);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState("");
  const ready = a.audience !== "course" || !!a.courseId;
  const count = useQuery({ queryKey: ["admin", "whatsapp", "bulk-count", a], queryFn: () => whatsappBulkCount(a), enabled: ready });
  const n = ready ? count.data?.count : undefined;
  const m = useMutation({
    mutationFn: () => startWhatsappBulk({ ...a, text, gap, startAt: later ? new Date(at).toISOString() : null }),
    onSuccess: () => { toast.success(later ? "Message scheduled" : "Sending starts within a minute"); qc.invalidateQueries({ queryKey: ["admin", "whatsapp", "bulk"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <div className="space-y-4">
    <div className="space-y-2"><Label>Send to</Label>
      <Select value={a.audience} onValueChange={(v) => setA({ ...a, audience: v as WaAudience["audience"] })}><SelectTrigger aria-label="Send to"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="imported">Students we created accounts for (imported)</SelectItem><SelectItem value="course">Students of one course</SelectItem><SelectItem value="all">All students</SelectItem></SelectContent></Select>
      {a.audience === "course" && <Select value={a.courseId} onValueChange={(v) => setA({ ...a, courseId: v })}><SelectTrigger aria-label="Course"><SelectValue placeholder="Choose a course" /></SelectTrigger><SelectContent>{courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent></Select>}
      <div className="flex items-center justify-between gap-3 pt-1"><Label htmlFor="bulk-never" className="font-normal">Only students who have never logged in</Label><Switch id="bulk-never" checked={a.neverSignedIn} onCheckedChange={(v) => setA({ ...a, neverSignedIn: v })} /></div>
      {n !== undefined && <p className="text-sm text-primary" data-testid="bulk-count">{n} {n === 1 ? "student" : "students"} will get this message</p>}
    </div>
    <div className="space-y-2"><Label htmlFor="bulk-text">Message</Label><Textarea id="bulk-text" rows={10} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-xs text-muted-foreground">Filled in for each student: {"{{name}} {{email}} {{phone}} {{login_url}} {{site_url}}"}</p></div>
    <div className="space-y-2"><Label htmlFor="bulk-gap">Seconds between two messages</Label>
      <div className="flex gap-2"><Input id="bulk-gap" type="number" min={10} max={3600} value={gap} onChange={(e) => setGap(Number(e.target.value))} />
        {[30, 60, 120].map((s) => <Button key={s} type="button" variant={gap === s ? "default" : "outline"} onClick={() => setGap(s)}>{s}s</Button>)}</div>
      {n ? <p className="text-xs text-muted-foreground">All {n} will take {span(n * (gap + 2))}. You can close this page; sending continues on the server.{n > dailyLimit ? ` Your daily limit is ${dailyLimit}, so the rest goes the next day.` : ""}</p> : null}
    </div>
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3"><Label htmlFor="bulk-later">Start at a set time</Label><Switch id="bulk-later" checked={later} onCheckedChange={setLater} /></div>
      {later && <Input type="datetime-local" aria-label="Start time" value={at} onChange={(e) => setAt(e.target.value)} />}
    </div>
    <AlertDialog><AlertDialogTrigger asChild><Button disabled={!n || !text.trim() || gap < 10 || (later && !at) || m.isPending}>{m.isPending ? "Starting…" : later ? "Schedule message" : "Send to all"}</Button></AlertDialogTrigger>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Send this to {n} {n === 1 ? "student" : "students"}?</AlertDialogTitle><AlertDialogDescription>One message every {gap} seconds{later && at ? `, starting ${new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : ", starting now"}. You can pause or cancel while it runs.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Back</AlertDialogCancel><AlertDialogAction onClick={() => m.mutate()}>{later ? "Schedule" : "Send"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
