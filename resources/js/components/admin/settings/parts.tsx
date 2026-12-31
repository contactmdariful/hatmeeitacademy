import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, CircleAlert, CircleDashed, KeyRound, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { integrationsQuery, runIntegrationTest, saveIntegrationCredentials } from "@/lib/integrations.functions";
import { smsBalance } from "@/lib/campaigns.functions";
import { cq, retryMessage, saveTemplate, saveTracking } from "@/lib/comms.functions";
import type { IntegrationKey, IntegrationState, TestableKey } from "@/lib/integration-rules";

export function SettingsHeader({ title, description }: { title: string; description: string }) {
  return <div><h1 className="text-2xl font-bold">{title}</h1><p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p></div>;
}
export function Section({ title, description, children, actions }: { title: string; description?: string; children: ReactNode; actions?: ReactNode }) {
  return <section className="admin-card space-y-4 p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">{title}</h2>{description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}</div>{actions}</div>
    {children}
  </section>;
}

const stateUi: Record<IntegrationState, { label: string; icon: typeof CheckCircle2; cls: string }> = {
  not_configured: { label: "Not configured", icon: CircleDashed, cls: "text-muted-foreground" },
  unverified: { label: "Configured · not tested", icon: CircleAlert, cls: "text-primary" },
  verified: { label: "Test passed", icon: CheckCircle2, cls: "text-success" },
  failed: { label: "Last test failed", icon: XCircle, cls: "text-destructive" },
};

/** Status, masked key presence and (where the provider supports one) a real test for one provider. */
export function ProviderPanel({ k, title, note, settingLabel, presets }: { k: IntegrationKey; title: string; note: string; settingLabel?: string; presets?: Preset[] }) {
  const { data } = useSuspenseQuery(integrationsQuery());
  const item = data.find((d) => d.key === k)!;
  const ui = stateUi[item.state as IntegrationState];
  const testable = (["email", "sms", "bkash", "paystation", "meta", "tiktok"] as string[]).includes(k);
  const qc = useQueryClient(); const run = useServerFn(runIntegrationTest);
  const [phone, setPhone] = useState(""); const [code, setCode] = useState(""); const [email, setEmail] = useState(""); const bal = useServerFn(smsBalance);
  const balM = useMutation({ mutationFn: () => bal(), onSuccess: (r: { balance: string }) => toast.success(`SMS balance: ${r.balance}`), onError: (e) => toast.error((e as Error).message) });
  const needsCode = k === "meta" || k === "tiktok";
  const m = useMutation({
    mutationFn: () => run({ data: { key: k as TestableKey, phone: phone || undefined, email: email || undefined, testCode: code || undefined } }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["admin", "integrations"] }); r.ok ? toast.success(r.message) : toast.error(r.message); },
    onError: (e) => toast.error((e as Error).message),
  });
  const configured = item.state !== "not_configured";
  return <Section title={title} actions={<span className={`inline-flex items-center gap-1.5 text-xs font-medium ${ui.cls}`}><ui.icon className="h-4 w-4" />{ui.label}</span>}>
    {item.keyMissing && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">Encryption key not set on this server — saved credentials can't be used or saved here. Hosting secrets still apply.</p>}
    <div className="flex flex-wrap gap-1.5">
      {item.secrets.map((s) => <Badge key={s.name} variant="outline" className={s.set ? "text-success" : s.locked ? "text-destructive" : "text-muted-foreground"}><KeyRound className="mr-1 h-3 w-3" />{s.name} · {s.set ? "set ••••" : s.locked ? "saved · cannot unlock here" : "missing"}</Badge>)}
      {settingLabel && <Badge variant="outline" className={item.settingSet ? "text-success" : "text-muted-foreground"}>{settingLabel} · {item.settingSet ? "saved" : "missing"}</Badge>}
    </div>
    <p className="text-xs text-muted-foreground">{note}</p>
    {item.lastTest && <p className={`text-xs ${item.lastTest.ok ? "text-success" : "text-destructive"}`}>Last test {new Date(item.lastTest.at).toLocaleString("en-GB")}: {item.lastTest.message}</p>}
    {testable && <div className="flex flex-wrap items-center gap-2">
      {k === "email" && <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="test@gmail.com (any inbox)" aria-label="Test email address" className="h-9 w-64" />}
      {k === "sms" && <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" aria-label="Test phone number" className="h-9 w-40" />}
      {needsCode && <Input value={code} onChange={(e) => setCode(e.target.value.trim())} placeholder="Test event code" aria-label="Test event code" className="h-9 w-44" />}
      <Button size="sm" disabled={!configured || m.isPending || (k === "sms" && !phone) || (needsCode && !code)} onClick={() => m.mutate()}>{m.isPending && <Loader2 className="animate-spin" />}Run test</Button>
      {k === "sms" && <Button size="sm" variant="outline" disabled={!configured || balM.isPending} onClick={() => balM.mutate()}>{balM.isPending && <Loader2 className="animate-spin" />}Check balance</Button>}
    </div>}
    <CredentialForm presets={presets} k={k} fields={[...item.secrets, ...(item.optional ?? [])]} optional={(item.optional ?? []).map((o: { name: string }) => o.name)} />
  </Section>;
}

export type Preset = { label: string; values: Record<string, string> };
const PLAIN = new Set(["SMTP_HOST", "SMTP_PORT", "SMTP_USERNAME", "EMAIL_FROM", "EMAIL_FROM_NAME", "EMAIL_REPLY_TO"]);
const label = (n: string) => n.replace(/^(BKASH|PAYSTATION|BULKSMSBD|META|TIKTOK|GA4|SMTP)_/, "").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

/** Write-only credential editor: saved values are never sent back; blank fields keep the current value. */
function CredentialForm({ k, fields, optional, presets }: { k: IntegrationKey; fields: { name: string; set: boolean; source?: string | null }[]; optional: string[]; presets?: Preset[] }) {
  const [v, setV] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const qc = useQueryClient(); const save = useServerFn(saveIntegrationCredentials);
  const m = useMutation({
    mutationFn: (clear: string[]) => save({ data: { key: k, values: clear.length ? {} : v, clear } }),
    onSuccess: (r) => { setV({}); qc.invalidateQueries({ queryKey: ["admin", "integrations"] }); toast.success(r.cleared.length ? "Saved value removed" : "Credentials saved securely"); },
    onError: (e: Error) => toast.error(parseZod(e.message)),
  });
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}><KeyRound />Update credentials</Button>;
  return <form className="space-y-3 rounded-lg border border-border p-4" onSubmit={(e) => { e.preventDefault(); m.mutate([]); }}>
    <p className="text-xs text-muted-foreground">Values are encrypted on the server and never shown again. Leave a field blank to keep its current value.</p>
    {presets && <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">Quick fill:</span>{presets.map((p) => <Button key={p.label} type="button" size="sm" variant="outline" onClick={() => setV({ ...v, ...p.values })}>{p.label}</Button>)}</div>}
    <div className="grid gap-3 sm:grid-cols-2">{fields.map((f) => <div key={f.name} className="space-y-1">
      <Label htmlFor={`c-${f.name}`}>{label(f.name)}{optional.includes(f.name) && <span className="text-muted-foreground"> (optional)</span>}</Label>
      {f.name === "SMTP_ENCRYPTION"
        ? <select id={`c-${f.name}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={v[f.name] ?? ""} onChange={(e) => setV({ ...v, [f.name]: e.target.value })}>
            <option value="">{f.set ? "Saved (choose to replace)" : "Choose…"}</option><option value="tls">STARTTLS (port 587)</option><option value="ssl">SSL/TLS (port 465)</option><option value="none">None (port 25, not secure)</option></select>
        : <Input id={`c-${f.name}`} type={PLAIN.has(f.name) || f.name.endsWith("_BASE_URL") || f.name.endsWith("SENDER_ID") ? "text" : "password"} autoComplete="off"
            placeholder={f.set ? "Saved •••••• (enter to replace)" : f.name.endsWith("_BASE_URL") ? "https://… (blank = live default)" : "Not set"}
            value={v[f.name] ?? ""} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} />}
      {f.source === "admin" && <button type="button" className="text-xs text-muted-foreground underline hover:text-destructive" disabled={m.isPending} onClick={() => m.mutate([f.name])}>Remove saved value</button>}
    </div>)}</div>
    <div className="flex gap-2"><Button type="submit" size="sm" disabled={m.isPending || !Object.values(v).some((x) => x.trim())}>{m.isPending && <Loader2 className="animate-spin" />}Save credentials</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => { setV({}); setOpen(false); }}>Cancel</Button></div>
  </form>;
}

export function TemplateList({ channel }: { channel: "email" | "sms" }) {
  const { data } = useSuspenseQuery(cq.admin());
  const rows = data.templates.filter((t) => t.channel === channel);
  return <Section title={`${channel === "email" ? "Email" : "SMS"} templates`} description="Placeholders: {{name}}, {{url}}, {{order_number}}, {{amount}}, {{item}}, {{ticket_number}}, {{subject}}. Bangla or English text is fine.">
    {rows.length ? rows.map((t) => <TemplateCard key={`${t.key}-${t.channel}`} t={t} />) : <p className="text-sm text-muted-foreground">No templates for this channel.</p>}
  </Section>;
}

function TemplateCard({ t }: { t: any }) {
  const [subject, setSubject] = useState(t.subject); const [body, setBody] = useState(t.body); const [active, setActive] = useState(t.is_active);
  const qc = useQueryClient(); const save = useServerFn(saveTemplate);
  const m = useMutation({
    mutationFn: () => save({ data: { key: t.key, channel: t.channel, subject, body, is_active: active } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "comms"] }); toast.success("Template saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <form className="space-y-3 rounded-lg border border-border p-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
    <div className="flex items-center justify-between gap-2">
      <p className="font-semibold">{t.name}</p>
      <div className="flex items-center gap-2"><Switch id={`a-${t.key}-${t.channel}`} checked={active} onCheckedChange={setActive} /><Label htmlFor={`a-${t.key}-${t.channel}`}>Send</Label></div>
    </div>
    {t.channel === "email" && <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" maxLength={300} aria-label="Subject" />}
    <Textarea rows={t.channel === "sms" ? 2 : 6} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Message" />
    {t.channel === "sms" && <p className="text-xs text-muted-foreground">{body.length} characters</p>}
    <Button type="submit" size="sm" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save changes"}</Button>
  </form>;
}

export function DeliveryLog({ channel }: { channel: "email" | "sms" }) {
  const { data } = useSuspenseQuery(cq.admin());
  const rows = data.outbox.filter((r) => r.channel === channel);
  const qc = useQueryClient(); const retry = useServerFn(retryMessage);
  const m = useMutation({
    mutationFn: (id: string) => retry({ data: { id } }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["admin", "comms"] }); toast.message(`Result: ${r.status}`); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <Section title="Delivery log" description="Each event is sent once. Failed messages retry automatically (up to 3 attempts); you can retry manually too.">
    {!rows.length ? <p className="text-sm text-muted-foreground">No messages yet.</p> : <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead className="text-left text-xs uppercase text-muted-foreground"><tr><th className="p-2">When</th><th className="p-2">Message</th><th className="p-2">To</th><th className="p-2">Status</th><th className="p-2" /></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-border align-top">
        <td className="whitespace-nowrap p-2">{new Date(r.created_at).toLocaleString("en-GB")}</td><td className="p-2">{r.template_key}</td><td className="p-2">{r.recipient}</td>
        <td className="p-2"><Badge variant={r.status === "sent" ? "default" : r.status === "failed" ? "destructive" : "secondary"}>{r.status}</Badge>{r.last_error && <p className="mt-1 max-w-xs text-xs text-muted-foreground">{r.last_error}</p>}</td>
        <td className="p-2">{r.status !== "sent" && <Button size="sm" variant="ghost" disabled={m.isPending} onClick={() => m.mutate(r.id)}>Retry</Button>}</td>
      </tr>)}</tbody></table></div>}
  </Section>;
}

type TrackKey = "ga4_id" | "gtm_id" | "meta_pixel_id" | "tiktok_pixel_id" | "clarity_id" | "google_ads_id" | "google_ads_label" | "meta_test_event_code";
/** Saves only the listed public tag IDs; other tracking settings are untouched. */
export function TagIdForm({ title, description, fields }: { title: string; description: string; fields: { key: TrackKey; label: string; placeholder: string }[] }) {
  const { data: c } = useSuspenseQuery(cq.tracking());
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, ((c as any)[f.key] as string | null) ?? ""])));
  const qc = useQueryClient(); const save = useServerFn(saveTracking);
  const m = useMutation({
    mutationFn: () => save({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["public", "tracking"] }); qc.invalidateQueries({ queryKey: ["admin", "integrations"] }); toast.success("Changes saved"); },
    onError: (e: Error) => toast.error(parseZod(e.message)),
  });
  return <Section title={title} description={description}>
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-2">{fields.map((f) => <div key={f.key} className="space-y-1"><Label htmlFor={f.key}>{f.label}</Label><Input id={f.key} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value.trim() })} /></div>)}</div>
      <p className="text-xs text-muted-foreground">Tracking is {c.enabled ? "on" : "off"} site-wide{c.require_consent ? " and waits for visitor consent" : ""} (change in Consent & Privacy).</p>
      <Button type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save changes"}</Button>
    </form>
  </Section>;
}

/** zod errors arrive as JSON text; show the first message only. */
export function parseZod(msg: string) {
  try { const j = JSON.parse(msg); if (Array.isArray(j) && j[0]?.message) return j[0].message as string; } catch { /* plain text */ }
  return msg;
}
