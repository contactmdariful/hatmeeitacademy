import { useState } from "react";
import { useQuery } from '@tanstack/react-query';
import { savedSupportReplies, saveSupportReply } from '@/lib/live-support-admin.functions';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSupportRealtime } from './useSupportRealtime';
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { mq, replyTicket } from "@/lib/membership.functions";
import { slaBreached } from "@/lib/membership-rules";

export const STATUS_LABEL: Record<string, string> = { open: "Open", waiting_customer: "Awaiting reply", resolved: "Resolved", closed: "Closed" };

export function TicketStatus({ t }: { t: any }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge variant={t.status === "open" ? "default" : "secondary"}>{STATUS_LABEL[t.status] ?? t.status}</Badge>
      {slaBreached(t) && <Badge variant="destructive">Overdue</Badge>}
    </span>
  );
}

export function TicketThread({ number, staffView = false }: { number: string; staffView?: boolean }) {
  const { data } = useSuspenseQuery(mq.ticket(number));
  const qc = useQueryClient();
  const reply = useServerFn(replyTicket);
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  useSupportRealtime(data?.ticket.id);
  const saved = useQuery({ queryKey: ['support', 'saved-replies'], queryFn: () => savedSupportReplies(), enabled: staffView });
  const saveReply = useServerFn(saveSupportReply);
  const m = useMutation({
    mutationFn: () => { if (!data) throw new Error('Ticket unavailable'); return reply({ data: { ticketId: data.ticket.id, body, internal, asStaff: staffView } }); },
    onSuccess: async () => {
      setBody(""); setInternal(false);
      await qc.invalidateQueries({ queryKey: ["support", "ticket", number] });
      qc.invalidateQueries({ queryKey: ["me", "tickets"] });
      qc.invalidateQueries({ queryKey: ["admin", "tickets"] });
      toast.success(internal ? "Note added" : "Reply sent");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  if (!data) return <p className="text-sm text-muted-foreground">Ticket not found.</p>;
  const closed = data.ticket.status === "closed";
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {data.messages.map((msg) => (
          <div key={msg.id} className={`rounded-lg border p-4 ${msg.is_internal ? "border-dashed border-primary/50 bg-primary-soft" : msg.is_staff ? "border-primary/30 bg-card" : "border-border bg-muted/40"}`}>
            <p className="text-xs text-muted-foreground">
              <b className="text-foreground">{msg.is_staff ? (staffView ? msg.author?.full_name ?? "Staff" : "Hatmee support") : msg.author?.full_name ?? "Customer"}</b>
              {msg.is_internal && " · internal note"} · {new Date(msg.created_at).toLocaleString()}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm">{msg.body}</p>
          </div>
        ))}
      </div>
      {closed && !staffView ? (
        <p className="text-sm text-muted-foreground">This ticket is closed. Open a new ticket if you need more help.</p>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) m.mutate(); }}>
          {staffView && <div className="flex gap-2"><Select onValueChange={id => { const reply = saved.data?.find(r => r.id === id); if (reply) setBody(reply.body); }}><SelectTrigger aria-label="Saved replies"><SelectValue placeholder="Saved replies" /></SelectTrigger><SelectContent>{saved.data?.map(r => <SelectItem key={r.id} value={r.id}>{r.title}</SelectItem>)}</SelectContent></Select><Button type="button" variant="outline" disabled={!body.trim()} onClick={async () => { const title = window.prompt('Saved reply title'); if (!title) return; try { await saveReply({ data: { title, body } }); await saved.refetch(); } catch { toast.error('Reply not saved'); } }}>Save reply</Button></div>}
          <Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={internal ? "Internal note (customer can't see this)" : "Write a reply…"} maxLength={5000} />
          <div className="flex items-center justify-between gap-3">
            {staffView ? (
              <div className="flex items-center gap-2"><Switch id="internal" checked={internal} onCheckedChange={setInternal} /><Label htmlFor="internal">Internal note</Label></div>
            ) : <span />}
            <Button type="submit" disabled={m.isPending || !body.trim()}>{m.isPending ? "Sending…" : internal ? "Add note" : "Send reply"}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
