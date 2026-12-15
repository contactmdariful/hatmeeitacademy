import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { grantMembership, mq, setMembershipStatus } from "@/lib/membership.functions";
import { PERIOD_LABEL, type Period } from "@/lib/membership-rules";

export const Route = createFileRoute("/_authenticated/admin/memberships")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(mq.adminMemberships()), context.queryClient.ensureQueryData(mq.planOptions())]),
  head: () => ({ meta: [{ title: "Memberships — Admin" }, { name: "description", content: "Manage member subscriptions." }, { property: "og:title", content: "Memberships — Admin" }, { property: "og:description", content: "Manage member subscriptions." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: MembershipsAdmin,
});

function MembershipsAdmin() {
  const { data } = useSuspenseQuery(mq.adminMemberships());
  const qc = useQueryClient();
  const setStatus = useServerFn(setMembershipStatus);
  const m = useMutation({
    mutationFn: (v: { id: string; status: "active" | "cancelled" }) => setStatus({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "memberships"] }); toast.success("Membership updated"); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Memberships</h1>
        <Button asChild variant="outline"><Link to="/admin/content/$resource" params={{ resource: "membership_plans" }}>Edit plans</Link></Button>
      </div>
      <GrantForm />
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="p-3">Member</th><th className="p-3">Plan</th><th className="p-3">Expires</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody>
            {data.length === 0 && <tr><td colSpan={5} className="p-4 text-muted-foreground">No members yet.</td></tr>}
            {data.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="p-3"><p className="font-medium">{r.user?.full_name}</p><p className="text-xs text-muted-foreground">{r.user?.email ?? r.user?.phone}</p></td>
                <td className="p-3">{r.plan?.name} <span className="text-xs text-muted-foreground">({PERIOD_LABEL[r.plan?.period as Period]}, {r.source})</span></td>
                <td className="p-3">{new Date(r.expires_at).toLocaleDateString()}</td>
                <td className="p-3"><Badge variant={r.active ? "default" : "secondary"}>{r.active ? "Active" : r.status === "cancelled" ? "Cancelled" : "Expired"}</Badge></td>
                <td className="p-3 text-right">
                  {r.status === "active"
                    ? <Button size="sm" variant="ghost" disabled={m.isPending} onClick={() => confirm("Cancel this membership now?") && m.mutate({ id: r.id, status: "cancelled" })}>Cancel</Button>
                    : <Button size="sm" variant="ghost" disabled={m.isPending} onClick={() => m.mutate({ id: r.id, status: "active" })}>Reactivate</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GrantForm() {
  const { data: plans } = useSuspenseQuery(mq.planOptions());
  const [identifier, setIdentifier] = useState("");
  const [planId, setPlanId] = useState("");
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");
  const grant = useServerFn(grantMembership);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => grant({ data: { identifier, planId, expiresAt: new Date(`${expires}T23:59:59`).toISOString(), note } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "memberships"] }); setIdentifier(""); setNote(""); toast.success("Membership granted"); },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Grant or extend a membership</CardTitle></CardHeader>
      <CardContent>
        {plans.length === 0 ? <p className="text-sm text-muted-foreground">Create a plan first.</p> : (
          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5 md:items-end" onSubmit={(e) => { e.preventDefault(); if (planId && expires) m.mutate(); }}>
            <div className="space-y-1 xl:col-span-2"><Label htmlFor="who">Student email or phone</Label><Input id="who" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required /></div>
            <div className="space-y-1"><Label>Plan</Label>
              <Select value={planId} onValueChange={setPlanId}><SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
                <SelectContent>{plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="space-y-1"><Label htmlFor="exp">Expires on</Label><Input id="exp" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} required /></div>
            <Button type="submit" disabled={m.isPending || !planId}>{m.isPending ? "Saving…" : "Grant"}</Button>
            <div className="space-y-1 md:col-span-5"><Label htmlFor="note">Note (optional)</Label><Input id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Paid in cash at office" /></div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
