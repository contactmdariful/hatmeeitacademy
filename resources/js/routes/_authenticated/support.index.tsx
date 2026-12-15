import { studentRouteGuard } from "@/lib/student-route-guard";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LifeBuoy } from "lucide-react";
import { StudentShell } from "@/components/student/StudentShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TicketStatus } from "@/components/support/TicketThread";
import { createTicket, mq } from "@/lib/membership.functions";

export const Route = createFileRoute("/_authenticated/support/")({
  beforeLoad: studentRouteGuard,
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(mq.myMemberships()), context.queryClient.ensureQueryData(mq.myTickets())]),
  head: () => ({ meta: [{ title: "Support — Hatmee IT Academy" }, { name: "description", content: "Open and track your membership support tickets." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Support — Hatmee IT Academy" }, { property: "og:description", content: "Open and track your membership support tickets." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SupportPage,
});

const CATS = [["general", "General question"], ["technical", "Technical issue"], ["website", "Website"], ["marketing", "Marketing"], ["billing", "Billing"], ["other", "Other"]] as const;

function SupportPage() {
  const { data: ms } = useSuspenseQuery(mq.myMemberships());
  const { data: tickets } = useSuspenseQuery(mq.myTickets());
  const active = ms.filter((m) => m.active);
  return (
    <StudentShell>
      <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
        <h1 className="flex items-center gap-2 text-3xl font-bold"><LifeBuoy className="h-7 w-7 text-primary" />Support</h1>
        {active.length ? (
          <>
            <p className="text-sm text-muted-foreground">
              {active.map((m) => `${m.plan.name} — until ${new Date(m.expires_at).toLocaleDateString()}, reply within ${m.plan.response_hours}h`).join(" · ")}
            </p>
            <NewTicket />
          </>
        ) : (
          <Card><CardContent className="space-y-3 pt-6 text-sm">
            <p>Support tickets are part of our business-support membership.</p>
            <Button asChild><Link to="/membership">See membership plans</Link></Button>
            <p className="text-muted-foreground">Questions about a course? Ask in the course's discussion inside the player, or use the <Link to="/contact" className="text-primary underline">contact form</Link>.</p>
          </CardContent></Card>
        )}
        <section>
          <h2 className="text-xl font-bold">My tickets</h2>
          {tickets.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No tickets yet.</p> : (
            <div className="mt-3 divide-y divide-border rounded-lg border border-border">
              {tickets.map((t) => (
                <Link key={t.id} to="/support/$number" params={{ number: t.ticket_number }} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-muted/50">
                  <div><p className="font-medium">{t.subject}</p><p className="text-xs text-muted-foreground">{t.ticket_number} · updated {new Date(t.last_activity_at).toLocaleString()}</p></div>
                  <TicketStatus t={t} />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </StudentShell>
  );
}

function NewTicket() {
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<(typeof CATS)[number][0]>("general");
  const [body, setBody] = useState("");
  const create = useServerFn(createTicket);
  const qc = useQueryClient();
  const nav = useNavigate();
  const m = useMutation({
    mutationFn: () => create({ data: { subject, category, body } }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["me", "tickets"] });
      qc.invalidateQueries({ queryKey: ["admin", "tickets"] });
      toast.success("Ticket opened");
      nav({ to: "/support/$number", params: { number: r.number } });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Card>
      <CardHeader><CardTitle>Open a new ticket</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <div className="space-y-2"><Label htmlFor="subject">Subject</Label><Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} minLength={5} maxLength={200} required /></div>
            <div className="space-y-2"><Label>Topic</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{CATS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2"><Label htmlFor="body">How can we help?</Label><Textarea id="body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} minLength={10} maxLength={5000} required /></div>
          <Button type="submit" disabled={m.isPending}>{m.isPending ? "Sending…" : "Open ticket"}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
