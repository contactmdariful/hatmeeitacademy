import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { seoHead } from "@/lib/seo";
import { cq, saveTemplate } from "@/lib/comms.functions";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { StaffEmailSettings } from "@/components/admin/settings/StaffEmailSettings";
import { staffEmailSettingsQuery } from "@/lib/staff-email.functions";

export const Route = createFileRoute("/_authenticated/admin/notification-settings")({
  head: () => seoHead({ title: "Notification settings", description: "Choose which events send email, SMS and in-app notices.", path: "/admin/notification-settings", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(cq.admin()), context.queryClient.ensureQueryData(staffEmailSettingsQuery())]),
  component: Notifications,
});

const EVENTS = [
  { key: "welcome", label: "Registration" },
  { key: "payment_paid", label: "Successful payment & enrollment" },
  { key: "ticket_opened", label: "Support ticket opened" },
  { key: "ticket_reply", label: "Support reply" },
];
const NOT_WIRED = ["Password recovery (sent by the sign-in system's own email)", "Live class reminders", "Assignment graded", "Certificate issued", "Membership renewal / expiry"];

function Toggle({ t }: { t: any }) {
  const qc = useQueryClient(); const save = useServerFn(saveTemplate);
  const m = useMutation({
    mutationFn: (on: boolean) => save({ data: { key: t.key, channel: t.channel, subject: t.subject, body: t.body, is_active: on } }),
    onSuccess: (_r, on) => { qc.invalidateQueries({ queryKey: ["admin", "comms"] }); toast.success(`${t.channel === "email" ? "Email" : "SMS"} ${on ? "on" : "off"} for ${t.name}`); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <Switch aria-label={`${t.name} ${t.channel}`} checked={m.isPending ? !!m.variables : t.is_active} disabled={m.isPending} onCheckedChange={(on) => m.mutate(on)} />;
}

function Notifications() {
  const { data } = useSuspenseQuery(cq.admin());
  const find = (k: string, c: string) => data.templates.find((t) => t.key === k && t.channel === c);
  return <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Notification settings" description="Turn each channel on or off per event. Each event is sent at most once per channel." />
    <StaffEmailSettings />
    <Section title="Delivery rules" description="Message wording is edited in Email settings and SMS settings.">
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">Event</th><th className="p-2">Email</th><th className="p-2">SMS</th><th className="p-2">In-app</th></tr></thead>
        <tbody>{EVENTS.map((e) => { const em = find(e.key, "email"); const sm = find(e.key, "sms"); return <tr key={e.key} className="border-t border-border">
          <td className="p-2 font-medium">{e.label}</td>
          <td className="p-2">{em ? <Toggle t={em} /> : <span className="text-xs text-muted-foreground">No template</span>}</td>
          <td className="p-2">{sm ? <Toggle t={sm} /> : <span className="text-xs text-muted-foreground">No template</span>}</td>
          <td className="p-2 text-xs text-muted-foreground">{e.key === "ticket_reply" ? <Badge variant="outline">Always · Messages</Badge> : "—"}</td>
        </tr>; })}</tbody></table></div>
      <p className="text-xs text-muted-foreground">In-app: course announcements and staff replies always appear in the student's Messages page with an unread badge.</p>
      <div className="flex gap-3 text-sm"><Link className="text-primary hover:underline" to="/admin/email-settings">Edit email templates</Link><Link className="text-primary hover:underline" to="/admin/sms-settings">Edit SMS templates</Link></div>
    </Section>
    <Section title="Not sent yet" description="These events don't send notifications in the app yet, so there is nothing to switch on.">
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">{NOT_WIRED.map((x) => <li key={x}>{x}</li>)}</ul>
    </Section>
  </div>;
}
