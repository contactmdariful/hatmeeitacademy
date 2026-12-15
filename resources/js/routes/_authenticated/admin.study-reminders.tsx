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
import { saveReminderSettings, sq, type ReminderSettings } from "@/lib/study.functions";

export const Route = createFileRoute("/_authenticated/admin/study-reminders")({
  head: () => seoHead({ title: "Study reminders", description: "Nudge students who stopped learning.", path: "/admin/study-reminders", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(sq.reminders()),
  component: Page,
});

function Page() {
  const { data } = useSuspenseQuery(sq.reminders());
  const qc = useQueryClient();
  const [s, setS] = useState<ReminderSettings>(data);
  useEffect(() => setS(data), [data]);
  const set = <K extends keyof ReminderSettings>(k: K, v: ReminderSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const m = useMutation({ mutationFn: () => saveReminderSettings(s), onSuccess: () => { toast.success("Saved"); void qc.invalidateQueries({ queryKey: ["admin", "study-reminders"] }); }, onError: (e: Error) => toast.error(e.message) });
  return <div className="mx-auto max-w-3xl space-y-5">
    <SettingsHeader title="Study reminders" description="Every day at 10 AM, students with an unfinished course who haven't studied for a while get a short, friendly nudge. Max one per week per student." />
    <Section title={`Sent in the last 30 days: ${data.sent_30d ?? 0}`} description="Placeholders: {{first_name}} {{name}} {{course}} {{progress}} {{url}}">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <label className="flex items-center gap-2 text-sm"><Switch checked={s.enabled} onCheckedChange={(v) => set("enabled", v)} />Send study reminders</label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="sr-days">Remind after this many days without studying</Label><Input id="sr-days" type="number" min={2} max={60} value={s.inactive_days} onChange={(e) => set("inactive_days", Number(e.target.value))} /></div>
          <div className="space-y-1"><Label htmlFor="sr-ch">Send by</Label><select id="sr-ch" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={s.channel} onChange={(e) => set("channel", e.target.value as ReminderSettings["channel"])}><option value="sms">SMS</option><option value="email">Email</option><option value="both">SMS and email</option></select></div>
        </div>
        {s.channel !== "email" && <div className="space-y-1"><Label htmlFor="sr-sms">SMS text</Label><Textarea id="sr-sms" rows={3} value={s.sms_text} onChange={(e) => set("sms_text", e.target.value)} /></div>}
        {s.channel !== "sms" && <><div className="space-y-1"><Label htmlFor="sr-subj">Email subject</Label><Input id="sr-subj" value={s.email_subject} onChange={(e) => set("email_subject", e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="sr-body">Email text</Label><Textarea id="sr-body" rows={6} value={s.email_body} onChange={(e) => set("email_body", e.target.value)} /></div></>}
        <Button type="submit" disabled={m.isPending}>{m.isPending && <Loader2 className="animate-spin" />}Save</Button>
      </form>
    </Section>
  </div>;
}
