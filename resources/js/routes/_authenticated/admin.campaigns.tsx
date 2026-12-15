import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Eye, Loader2, Send, FlaskConical } from "lucide-react";
import { seoHead } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Section, SettingsHeader } from "@/components/admin/settings/parts";
import { campaignPreview, campaignQuery, campaignSend, campaignTest, type CampaignInput, type CampaignPreview } from "@/lib/campaigns.functions";

const DEFAULT_SUBJECT = "Hatmee IT Academy-র নতুন প্ল্যাটফর্ম চালু — আপনার কোর্স অ্যাক্সেস প্রস্তুত";
const DEFAULT_EMAIL = `প্রিয় {{first_name}},

আসসালামু আলাইকুম। Hatmee IT Academy এখন নতুন ও আরও দ্রুত লার্নিং প্ল্যাটফর্মে চলে এসেছে। পুরাতন সাইটের স্টুডেন্ট হিসেবে আপনার কোর্স অ্যাক্সেস নতুন প্ল্যাটফর্মে পুনরায় চালু করে দেওয়া হয়েছে — আপনার ভিডিও ও লেসনগুলো আগের মতোই দেখতে পারবেন।

আপনার লগইন তথ্য:
ইউজারনেম: {{phone}} (অথবা আপনার ইমেইল {{email}})
পাসওয়ার্ড: মোবাইল নম্বর দিয়ে লগইন করলে আপনার মোবাইল নম্বরটিই পাসওয়ার্ড; ইমেইল দিয়ে লগইন করলে আপনার ইমেইল ঠিকানাটিই পাসওয়ার্ড।

[[লগইন করুন|{{login_url}}]]

লগইন করার পর নিরাপত্তার জন্য প্রোফাইল থেকে পাসওয়ার্ডটি পরিবর্তন করে নিন। কোনো সমস্যা হলে এই ইমেইলের উত্তরে জানান।

শুভকামনা,
Hatmee IT Academy`;
const DEFAULT_SMS = "Hatmee IT Academy-র নতুন প্ল্যাটফর্ম চালু! আপনার কোর্স অ্যাক্সেস দেওয়া হয়েছে। লগইন: hatmeeitacademy.com/login ইউজার: {{phone}} পাসওয়ার্ড: {{phone}}";
const VARS = ["{{first_name}}", "{{name}}", "{{phone}}", "{{email}}", "{{login_url}}"];

export const Route = createFileRoute("/_authenticated/admin/campaigns")({
  head: () => seoHead({ title: "Email & SMS campaigns", description: "Send an announcement to students.", path: "/admin/campaigns", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(campaignQuery()),
  component: Campaigns,
});

function Campaigns() {
  const { data } = useSuspenseQuery(campaignQuery());
  const qc = useQueryClient();
  const [audience, setAudience] = useState("imported_not_logged_in");
  const [useEmail, setUseEmail] = useState(true); const [useSms, setUseSms] = useState(true);
  const [name, setName] = useState("নতুন প্ল্যাটফর্ম — পুরাতন স্টুডেন্টদের জন্য");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT); const [emailBody, setEmailBody] = useState(DEFAULT_EMAIL); const [smsBody, setSmsBody] = useState(DEFAULT_SMS);
  const [testEmail, setTestEmail] = useState(""); const [testPhone, setTestPhone] = useState("");
  const [preview, setPreview] = useState<CampaignPreview | null>(null); const [confirmOpen, setConfirmOpen] = useState(false);
  const input = useMemo((): CampaignInput => ({ audience, name, sendEmail: useEmail, sendSms: useSms, emailSubject: subject, emailBody, smsBody, testEmail, testPhone }), [audience, name, useEmail, useSms, subject, emailBody, smsBody, testEmail, testPhone]);
  const aud = data.audiences.find((a) => a.key === audience);
  const pv = useServerFn(campaignPreview), ts = useServerFn(campaignTest), sd = useServerFn(campaignSend);
  const err = (e: unknown) => toast.error((e as Error).message);
  const previewM = useMutation({ mutationFn: () => pv({ data: input }), onSuccess: setPreview, onError: err });
  const testM = useMutation({ mutationFn: () => ts({ data: input }), onSuccess: (r) => { if (r.email) toast(r.email); if (r.sms) toast(r.sms); }, onError: err });
  const sendM = useMutation({
    mutationFn: () => sd({ data: { ...input, confirm: true } }),
    onSuccess: (r) => { toast.success(`Queued ${r.queued.email} emails and ${r.queued.sms} SMS. They are sent automatically over the next minutes.`); setConfirmOpen(false); qc.invalidateQueries({ queryKey: ["admin", "campaigns"] }); },
    onError: (e) => { setConfirmOpen(false); err(e); },
  });
  const chips = (set: (f: (v: string) => string) => void) => <div className="flex flex-wrap gap-1.5">{VARS.map((v) => <button key={v} type="button" className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted" onClick={() => set((t) => `${t}${v}`)}>{v}</button>)}</div>;
  const mailable = aud ? aud.email : 0, smsable = aud ? aud.sms : 0;
  const blocked = (!useEmail && !useSms) || (useEmail && !data.providers.email) || (useSms && !data.providers.sms);

  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Email & SMS campaigns" description="Send an announcement to a group of students in one click. Every message is branded, queued and sent automatically in small batches. Nothing is sent until you press Send." />

    <Section title="1 · Who should receive it?">
      <div className="grid gap-2 sm:grid-cols-3">
        {data.audiences.map((a) => <button key={a.key} type="button" onClick={() => { setAudience(a.key); setPreview(null); }} className={`rounded-lg border p-3 text-left text-sm ${audience === a.key ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}>
          <div className="font-medium">{a.label}</div><div className="mt-1 text-xs text-muted-foreground">{a.total} students · {a.email} with email · {a.sms} with a mobile number</div></button>)}
      </div>
      <p className="text-xs text-muted-foreground">"Have not logged in yet" is the best choice for a reminder: students who already signed in are skipped automatically.</p>
    </Section>

    <Section title="2 · Message">
      <div className="space-y-1.5"><Label htmlFor="cn">Campaign name (for your records)</Label><Input id="cn" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} /></div>
      <div className="flex flex-wrap gap-5">
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={useEmail} onCheckedChange={(v) => setUseEmail(!!v)} />Email {!data.providers.email && <span className="text-xs text-destructive">(SMTP not set up)</span>}</label>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={useSms} onCheckedChange={(v) => setUseSms(!!v)} />SMS {!data.providers.sms && <span className="text-xs text-destructive">(SMS not set up)</span>}</label>
      </div>
      {useEmail && <div className="space-y-2 rounded-lg border border-border p-3">
        <Label htmlFor="es">Email subject</Label><Input id="es" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} />
        <Label htmlFor="eb">Email message</Label><Textarea id="eb" rows={13} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} />
        {chips((f) => setEmailBody(f))}
        <p className="text-xs text-muted-foreground">The logo, colours, social icons and footer are added automatically. A button: <code>[[Button text|https://link]]</code>. A line with only a link becomes a button too.</p>
      </div>}
      {useSms && <div className="space-y-2 rounded-lg border border-border p-3">
        <Label htmlFor="sb">SMS text</Label><Textarea id="sb" rows={4} value={smsBody} onChange={(e) => setSmsBody(e.target.value)} maxLength={640} />
        {chips((f) => setSmsBody(f))}
        <p className="text-xs text-muted-foreground">{smsBody.length} characters. Bangla SMS costs more: one SMS holds 70 Bangla characters (160 English); longer ones are split into parts and each part uses credit.</p>
      </div>}
    </Section>

    <Section title="3 · Check, test, then send" description="Preview shows exactly what the first student will receive. A test sends one real message to the address/number you enter (SMS test uses credit).">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="test@gmail.com" aria-label="Test email" className="h-9 w-56" disabled={!useEmail} />
        <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="01XXXXXXXXX" aria-label="Test phone" className="h-9 w-40" disabled={!useSms} />
        <Button size="sm" variant="outline" disabled={testM.isPending || blocked || (!testEmail && !testPhone)} onClick={() => testM.mutate()}>{testM.isPending ? <Loader2 className="animate-spin" /> : <FlaskConical />}Send test</Button>
        <Button size="sm" variant="outline" disabled={previewM.isPending || (!useEmail && !useSms)} onClick={() => previewM.mutate()}>{previewM.isPending ? <Loader2 className="animate-spin" /> : <Eye />}Preview</Button>
      </div>
      {preview && <div className="space-y-3">
        <p className="text-sm">Will be sent to <b>{useEmail ? preview.recipients.email : 0}</b> emails and <b>{useSms ? preview.recipients.sms : 0}</b> SMS.
          {useEmail && <> Emails go out at about {data.emailHourlyCap}/hour (hosting limit protection): roughly {preview.estimate.emailMinutes} minutes in total.</>}
          {useSms && <> About {preview.estimate.smsCredits} SMS credits ({preview.smsSegments} per message).</>}</p>
        {preview.emailHtml && <iframe title="Email preview" sandbox="" srcDoc={preview.emailHtml} className="h-[560px] w-full rounded-lg border border-border bg-white" />}
        {preview.smsText && <div className="max-w-sm whitespace-pre-wrap rounded-2xl bg-muted p-3 text-sm">{preview.smsText}</div>}
      </div>}
      <div className="flex items-center gap-3 border-t border-border pt-4">
        <Button disabled={blocked || sendM.isPending || !aud || aud.total === 0} onClick={() => setConfirmOpen(true)}><Send />Send to {aud?.total ?? 0} students</Button>
        {aud && aud.total === 0 && <span className="text-xs text-muted-foreground">No one in this audience.</span>}
      </div>
    </Section>

    <Section title="Sent campaigns" description="Progress updates automatically. Failed messages are retried a few times; see Settings → Email / SMS delivery logs for details.">
      {data.campaigns.length === 0 ? <p className="text-sm text-muted-foreground">Nothing sent yet.</p> : <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-1 pr-3">When</th><th className="pr-3">Name</th><th className="pr-3">Email sent / queued / failed</th><th>SMS sent / queued / failed</th></tr></thead>
        <tbody>{data.campaigns.map((c) => <tr key={c.id} className="border-t border-border"><td className="py-2 pr-3 whitespace-nowrap">{new Date(c.created_at.replace(" ", "T") + "Z").toLocaleString("en-GB")}</td><td className="pr-3">{c.name}</td>
          <td className="pr-3">{c.recipients.email ? `${c.stats.email.sent} / ${c.stats.email.queued} / ${c.stats.email.failed}` : "—"}</td><td>{c.recipients.sms ? `${c.stats.sms.sent} / ${c.stats.sms.queued} / ${c.stats.sms.failed}` : "—"}</td></tr>)}</tbody></table></div>}
    </Section>

    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}><AlertDialogContent>
      <AlertDialogHeader><AlertDialogTitle>Send this announcement?</AlertDialogTitle>
        <AlertDialogDescription>{useEmail && <>{mailable} emails</>}{useEmail && useSms && " and "}{useSms && <>{smsable} SMS</>} will be queued for “{aud?.label}”. This cannot be undone once messages start going out. Tip: send a test to yourself first.</AlertDialogDescription></AlertDialogHeader>
      <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction disabled={sendM.isPending} onClick={(e) => { e.preventDefault(); sendM.mutate(); }}>{sendM.isPending && <Loader2 className="animate-spin" />}Yes, send</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent></AlertDialog>
  </div>;
}
