import { Suspense, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { TicketStatus, TicketThread, STATUS_LABEL } from "@/components/support/TicketThread";
import { myAccessQuery } from "@/lib/access.functions";
import { mq, updateTicket, deleteTicket } from "@/lib/membership.functions";
import { SupportSettings } from '@/components/support/SupportSettings';
import { supportPresence, markSupportRead } from '@/lib/live-support-admin.functions';
import { useSupportRealtime } from '@/components/support/useSupportRealtime';

export const Route = createFileRoute("/_authenticated/admin/support")({
  loader: ({ context }) => context.queryClient.ensureQueryData(mq.adminTickets("active", false)),
  head: () => ({ meta: [{ title: "Support tickets — Admin" }, { name: "description", content: "Answer and assign member support tickets." }, { property: "og:title", content: "Support tickets — Admin" }, { property: "og:description", content: "Answer and assign member support tickets." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SupportAdmin,
});

function SupportAdmin() {
  const { data: access } = useSuspenseQuery(myAccessQuery());
  const presence = useServerFn(supportPresence);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!available) return;
    const timer = setInterval(() => { void presence({ data: { available: true } }).catch(() => setAvailable(false)); }, 30000);
    return () => clearInterval(timer);
  }, [available, presence]);
  const [status, setStatus] = useState("active");
  const [mine, setMine] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = useQuery(mq.adminTickets(status, mine));
  const read = useServerFn(markSupportRead);
  useSupportRealtime();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Support tickets</h1>
      <div className="flex items-center gap-3"><Switch id="chat-availability" checked={available} onCheckedChange={async value => { try { await presence({ data: { available: value } }); setAvailable(value); } catch { toast.error('Availability not saved'); } }} /><Label htmlFor="chat-availability">Available for live chat</Label></div>
      <div className="flex flex-wrap items-center gap-4">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Needs attention</SelectItem>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2"><Switch id="mine" checked={mine} onCheckedChange={setMine} /><Label htmlFor="mine">Assigned to me</Label></div>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {list.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
          {list.data?.length === 0 && <p className="p-4 text-sm text-muted-foreground">No tickets here.</p>}
          {list.data?.map((t) => (
            <button key={t.id} onClick={() => { setOpen(t.ticket_number); void read({ data: { ticketId: t.id } }).then(() => list.refetch()).catch(() => toast.error('Read state not saved')); }} className={`block w-full p-4 text-left hover:bg-muted/50 ${open === t.ticket_number ? "bg-primary-soft" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{t.subject}{t.intake === 'live_chat' ? ' · Chat' : ''}{t.intake === 'live_chat' && (!t.staff_seen_at || t.last_activity_at > t.staff_seen_at) ? ' · Unread' : ''}</p><TicketStatus t={t} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.ticket_number} · {t.customer?.full_name} · {t.priority} · {t.assignee?.full_name ? `→ ${t.assignee.full_name}` : "unassigned"}
              </p>
            </button>
          ))}
        </div>
        <div>
          {open ? (
            <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
              <TicketDetail key={open} number={open} onDeleted={() => setOpen(null)} />
            </Suspense>
          ) : <p className="text-sm text-muted-foreground">Select a ticket to read and reply.</p>}
        </div>
      </div>
      {access.permissions.includes('settings.manage') && <SupportSettings />}
    </div>
  );
}

function TicketDetail({ number, onDeleted }: { number: string; onDeleted: () => void }) {
  const { data } = useSuspenseQuery(mq.ticket(number));
  const { data: access } = useSuspenseQuery(myAccessQuery());
  const staff = useQuery({ ...mq.supportStaff(), enabled: access.permissions.includes("support.assign") });
  const qc = useQueryClient();
  const update = useServerFn(updateTicket);
  const m = useMutation({
    mutationFn: (patch: { status?: any; priority?: any; assignedTo?: string | null }) => update({ data: { ticketId: data!.ticket.id, ...patch } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support", "ticket", number] });
      qc.invalidateQueries({ queryKey: ["admin", "tickets"] });
      qc.invalidateQueries({ queryKey: ["me", "tickets"] });
      toast.success("Ticket updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useServerFn(deleteTicket);
  const del = useMutation({
    mutationFn: () => remove({ data: { ticketId: data!.ticket.id } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "tickets"] }); onDeleted(); toast.success("Ticket deleted"); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!data) return null;
  const t = data.ticket;
  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 className="text-lg font-bold">{t.subject}</h2>
        <p className="text-sm text-muted-foreground">
          {t.customer?.full_name} · {t.customer?.email ?? ""} {t.customer?.phone ? `· ${t.customer.phone}` : ""} · {t.category}
          {t.due_at && ` · due ${new Date(t.due_at).toLocaleString()}`}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Select value={t.status} onValueChange={(v) => m.mutate({ status: v })}>
          <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
          <SelectContent>{Object.entries(STATUS_LABEL).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={t.priority} onValueChange={(v) => m.mutate({ priority: v })}>
          <SelectTrigger aria-label="Priority"><SelectValue /></SelectTrigger>
          <SelectContent>{["low", "normal", "high", "urgent"].map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
        </Select>
        {access.permissions.includes("support.assign") && (
          <Select value={t.assigned_to ?? "none"} onValueChange={(v) => m.mutate({ assignedTo: v === "none" ? null : v })}>
            <SelectTrigger aria-label="Assignee"><SelectValue placeholder="Assign" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {staff.data?.map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name || s.email}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>
      {access.permissions.includes("support.assign") && (
        <div className="flex justify-end">
          <button type="button" disabled={del.isPending} onClick={() => { if (confirm("Delete this ticket and all its messages permanently?")) del.mutate(); }} className="rounded-md border border-destructive/50 px-3 py-1.5 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50">
            {del.isPending ? "Deleting…" : "Delete ticket"}
          </button>
        </div>
      )}
      <TicketThread number={number} staffView />
    </div>
  );
}
