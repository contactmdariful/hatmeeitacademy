import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { finq, savePayout, setPayoutStatus } from "@/lib/finance.functions";
import { formatBdt } from "@/lib/format";
import { CompensationManager } from "@/components/admin/CompensationManager";
import { compensationQuery } from "@/lib/mentor.functions";

export const Route = createFileRoute("/_authenticated/admin/payouts")({
  head: () => ({ meta: [{ title: "Mentor payouts — Hatmee Admin" }, { name: "robots", content: "noindex" }, { name: "description", content: "Manage payouts at Hatmee IT Academy." }, { property: "og:title", content: "Mentor payouts — Hatmee Admin" }, { property: "og:description", content: "Manage payouts at Hatmee IT Academy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(finq.payouts()),context.queryClient.ensureQueryData(compensationQuery())]),
  component: PayoutsPage,
});

function PayoutsPage() {
  const { data } = useSuspenseQuery(finq.payouts());
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["mentor"] }); qc.invalidateQueries({ queryKey: ["me", "payouts"] }); };
  const save = useServerFn(savePayout);
  const setStatus = useServerFn(setPayoutStatus);
  const [f, setF] = useState({ mentorId: "", courseId: "none", periodStart: "", periodEnd: "", amount: "", basis: "", note: "" });
  const create = useMutation({
    mutationFn: () => save({ data: { ...f, courseId: f.courseId === "none" ? null : f.courseId, amount: Number(f.amount) } }),
    onSuccess: () => { toast.success("Payout recorded"); setF({ ...f, amount: "", basis: "", note: "" }); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const status = useMutation({
    mutationFn: (v: { id: string; status: "paid" | "void" | "approved"; reference: string }) => setStatus({ data: v }),
    onSuccess: () => { toast.success("Updated"); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const pending = data.payouts.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div className="max-w-[1440px] space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Mentor payouts</h1>
        <p className="text-sm text-muted-foreground">Private, staff-recorded compensation. Mentors see only their own entries. Pending total: {formatBdt(pending)}</p>
      </div>
      {data.canManage && (
        <Card>
          <CardHeader><CardTitle className="text-base">Record a payout</CardTitle></CardHeader>
          <CardContent>
            {data.mentors.length === 0 ? <p className="text-sm text-muted-foreground">Add a mentor first.</p> : (
              <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (!f.mentorId) { toast.error("Choose a mentor"); return; } create.mutate(); }}>
                <div><Label>Mentor</Label>
                  <Select value={f.mentorId} onValueChange={(v) => setF({ ...f, mentorId: v })}>
                    <SelectTrigger><SelectValue placeholder="Choose mentor" /></SelectTrigger>
                    <SelectContent>{data.mentors.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent>
                  </Select></div>
                <div><Label>Course (optional)</Label>
                  <Select value={f.courseId} onValueChange={(v) => setF({ ...f, courseId: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">No specific course</SelectItem>{data.courses.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
                  </Select></div>
                <div><Label>Period start</Label><Input type="date" required value={f.periodStart} onChange={(e) => setF({ ...f, periodStart: e.target.value })} /></div>
                <div><Label>Period end</Label><Input type="date" required value={f.periodEnd} onChange={(e) => setF({ ...f, periodEnd: e.target.value })} /></div>
                <div><Label>Amount (৳)</Label><Input type="number" step="0.01" min="0" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
                <div><Label>Basis</Label><Input placeholder="e.g. fixed monthly, 12 classes, 20% of batch" value={f.basis} onChange={(e) => setF({ ...f, basis: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>Internal note</Label><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
                <Button type="submit" className="w-fit" disabled={create.isPending}>Save as pending</Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}
      <div className="divide-y divide-border rounded-lg border border-border text-sm">
        {data.payouts.length === 0 && <p className="p-6 text-center text-muted-foreground">No payouts recorded.</p>}
        {data.payouts.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-48 flex-1">
              <p className="font-medium">{p.mentor?.name}{p.course?.title ? ` · ${p.course.title}` : ""}</p>
              <p className="text-xs text-muted-foreground">{p.period_start} → {p.period_end}{p.basis ? ` · ${p.basis}` : ""}{p.reference ? ` · Ref ${p.reference}` : ""}</p>
              {p.note && <p className="text-xs text-muted-foreground">{p.note}</p>}
            </div>
            <span className="font-semibold">{formatBdt(p.amount)}</span>
            <Badge variant={p.status === "paid" ? "default" : p.status === "pending" ? "secondary" : "outline"} className="capitalize">{p.status}</Badge>
            {data.canManage && ["pending","approved"].includes(p.status) && (
              <div className="flex gap-2">
                {p.status==="pending"?<Button size="sm" onClick={()=>status.mutate({id:p.id,status:"approved",reference:""})}>Approve payout</Button>:<Button size="sm" onClick={() => { const ref = window.prompt("Payment reference (bKash TrxID, bank ref, cash receipt no.)"); if (ref?.trim()) status.mutate({ id: p.id, status: "paid", reference: ref.trim() }); }}>Mark paid</Button>}
                <Button size="sm" variant="ghost" onClick={() => { if (window.confirm("Void this payout?")) status.mutate({ id: p.id, status: "void", reference: "" }); }}>Void</Button>
              </div>
            )}
          </div>
        ))}
      </div>
      <CompensationManager mentors={data.mentors} courses={data.courses} payouts={data.payouts} canManage={data.canManage} />
    </div>
  );
}
