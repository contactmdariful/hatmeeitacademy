import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { cq2, saveAbandonedSettings, type AbandonedSettings } from "@/lib/commerce.functions";
import { formatBdt } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/unfinished-orders")({
  head: () => seoHead({ title: "Unfinished orders", description: "Students who started checkout but didn't pay, and automatic reminders.", path: "/admin/unfinished-orders", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(cq2.abandoned()),
  component: Page,
});

function Page() {
  const { data } = useSuspenseQuery(cq2.abandoned());
  const qc = useQueryClient();
  const [s, setS] = useState<AbandonedSettings>(data.settings);
  useEffect(() => setS(data.settings), [data.settings]);
  const m = useMutation({ mutationFn: () => saveAbandonedSettings(s), onSuccess: () => { toast.success("Reminder settings saved"); void qc.invalidateQueries({ queryKey: ["admin", "abandoned"] }); }, onError: (e: Error) => toast.error(e.message) });
  const set = <K extends keyof AbandonedSettings>(k: K, v: AbandonedSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Unfinished orders" description="Students who opened the payment page but didn't finish in the last 30 days. Send them one automatic, friendly reminder." />
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="admin-card p-4"><p className="text-xs text-muted-foreground">Still unpaid</p><p className="text-2xl font-bold">{data.open}</p></div>
      <div className="admin-card p-4"><p className="text-xs text-muted-foreground">Reminded</p><p className="text-2xl font-bold">{data.reminded}</p></div>
      <div className="admin-card p-4"><p className="text-xs text-muted-foreground">Paid after a reminder</p><p className="text-2xl font-bold text-primary">{data.recovered}</p></div>
    </div>
    <Section title="Automatic reminder" description="Sent once per order, after the wait time below (never for orders older than 3 days). Placeholders: {{first_name}} {{name}} {{item}} {{url}}">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <label className="flex items-center gap-2 text-sm"><Switch checked={s.enabled} onCheckedChange={(v) => set("enabled", v)} />Send reminders</label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="ab-delay">Wait before reminding (minutes)</Label><Input id="ab-delay" type="number" min={15} max={10080} value={s.delay_minutes} onChange={(e) => set("delay_minutes", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label htmlFor="ab-ch">Send by</Label><select id="ab-ch" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={s.channel} onChange={(e) => set("channel", e.target.value as AbandonedSettings["channel"])}><option value="sms">SMS</option><option value="email">Email</option><option value="both">SMS and email</option></select></div>
        </div>
        {s.channel !== "email" && <div className="space-y-1"><Label htmlFor="ab-sms">SMS text</Label><Textarea id="ab-sms" rows={3} value={s.sms_text} onChange={(e) => set("sms_text", e.target.value)} /><p className="text-xs text-muted-foreground">{s.sms_text.length} characters</p></div>}
        {s.channel !== "sms" && <>
          <div className="space-y-1"><Label htmlFor="ab-subj">Email subject</Label><Input id="ab-subj" value={s.email_subject} onChange={(e) => set("email_subject", e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="ab-body">Email text</Label><Textarea id="ab-body" rows={6} value={s.email_body} onChange={(e) => set("email_body", e.target.value)} /><p className="text-xs text-muted-foreground">Use [[Button text|{"{{url}}"}]] for a button.</p></div>
        </>}
        <Button type="submit" disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
      </form>
    </Section>
    <Section title="Recent unpaid orders">
      {data.orders.length ? <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-2">Student</th><th>Item</th><th>Amount</th><th>Started</th><th>Reminder</th></tr></thead>
        <tbody className="divide-y divide-border">{data.orders.map((o) => <tr key={o.order_number}>
          <td className="py-2"><p className="font-medium">{o.full_name}</p><p className="text-xs text-muted-foreground">{o.phone || o.email}</p></td>
          <td>{o.item_title}</td><td>{formatBdt(o.amount)}</td>
          <td className="text-xs">{new Date(o.created_at.replace(" ", "T") + "Z").toLocaleString()}</td>
          <td className="text-xs">{o.reminder_sent_at ? "Sent" : "—"}</td>
        </tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">No unpaid orders.</p>}
    </Section>
  </div>;
}
