import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Mail, Plus, Trash2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { staffEmailSettingsQuery, saveStaffEmailSettings } from "@/lib/staff-email.functions";
import { staffEmailSchema } from "@/lib/staff-email-rules";
import { Section, parseZod } from "./parts";

export function StaffEmailSettings() {
  const { data } = useSuspenseQuery(staffEmailSettingsQuery());
  const [config, setConfig] = useState(data);
  const [email, setEmail] = useState("");
  const save = useServerFn(saveStaffEmailSettings);
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => save({ data: config }),
    onSuccess: (result) => { setConfig(result); qc.setQueryData(staffEmailSettingsQuery().queryKey, result); qc.invalidateQueries({ queryKey: ["admin", "comms"] }); toast.success("Staff enrollment alerts saved"); },
    onError: (error: Error) => toast.error(parseZod(error.message)),
  });
  function addEmail() {
    const parsed = staffEmailSchema.safeParse({ ...config, enabled: false, recipients: [...config.recipients, email] });
    if (!parsed.success) { toast.error("Enter a valid email address."); return; }
    setConfig({ ...config, recipients: parsed.data.recipients }); setEmail("");
  }
  return <Section title="Staff enrollment alerts" actions={<div className="flex items-center gap-2"><Label htmlFor="staff-alert-enabled">Send</Label><Switch id="staff-alert-enabled" checked={config.enabled} onCheckedChange={(enabled) => setConfig({ ...config, enabled })} /></div>}>
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
      <div className="space-y-2">
        <Label htmlFor="staff-alert-email">Admin / staff email</Label>
        <div className="flex gap-2"><Input id="staff-alert-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addEmail(); } }} placeholder="staff@yourdomain.com" /><Button type="button" size="icon" variant="outline" title="Add email" aria-label="Add email" onClick={addEmail} disabled={!email.trim()}><Plus /></Button></div>
        <ul className="divide-y divide-border">{config.recipients.map((recipient) => <li key={recipient} className="flex items-center gap-2 py-2"><Mail className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 break-all text-sm">{recipient}</span><Button type="button" variant="ghost" size="icon" title={`Remove ${recipient}`} aria-label={`Remove ${recipient}`} onClick={() => setConfig({ ...config, recipients: config.recipients.filter((value) => value !== recipient) })}><Trash2 /></Button></li>)}</ul>
        {!config.recipients.length && <p className="text-sm text-muted-foreground">No recipients added.</p>}
      </div>
      <div className="space-y-2"><Label htmlFor="staff-alert-subject">Email subject</Label><Input id="staff-alert-subject" value={config.subject} onChange={(event) => setConfig({ ...config, subject: event.target.value })} maxLength={300} /></div>
      <div className="space-y-2"><Label htmlFor="staff-alert-message">Email message</Label><Textarea id="staff-alert-message" rows={8} value={config.message} onChange={(event) => setConfig({ ...config, message: event.target.value })} maxLength={20000} /></div>
      <Button type="submit" disabled={mutation.isPending}><Save />{mutation.isPending ? "Saving…" : "Save staff alerts"}</Button>
    </form>
  </Section>;
}