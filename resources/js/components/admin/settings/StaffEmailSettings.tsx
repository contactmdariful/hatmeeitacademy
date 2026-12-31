import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Mail, MessageCircle, MessageSquareText, Plus, Trash2, Save, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { staffEmailSettingsQuery, saveStaffEmailSettings } from "@/lib/staff-email.functions";
import { staffEmailSchema } from "@/lib/staff-email-rules";
import { Section, parseZod } from "./parts";

type Phones = { enabled: boolean; numbers: string[]; message: string };
const EMPTY: Phones = { enabled: false, numbers: [], message: "" };
const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8}$/;

/** A list of recipients (emails or mobile numbers) with an input to add more and a remove button on each. */
function RecipientList({ id, label, icon: Icon, items, onAdd, onRemove, placeholder, type = "text", inputMode, validate, invalidMsg }: {
  id: string; label: string; icon: typeof Mail; items: string[]; onAdd: (v: string) => void; onRemove: (v: string) => void; placeholder: string; type?: string; inputMode?: "tel" | "email"; validate: (v: string) => boolean; invalidMsg: string;
}) {
  const [value, setValue] = useState("");
  const add = () => {
    const v = value.trim();
    if (!v) return;
    if (!validate(v)) { toast.error(invalidMsg); return; }
    onAdd(v); setValue("");
  };
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="flex gap-2">
      <Input id={id} type={type} inputMode={inputMode} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder={placeholder} />
      <Button type="button" variant="outline" onClick={add}><Plus />যোগ করুন</Button>
    </div>
    <ul className="divide-y divide-border">{items.map((r) => <li key={r} className="flex items-center gap-2 py-2"><Icon className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 break-all text-sm">{r}</span><Button type="button" variant="ghost" size="icon" aria-label={`${r} সরান`} onClick={() => onRemove(r)}><Trash2 /></Button></li>)}</ul>
    {!items.length && <p className="text-sm text-muted-foreground">এখনো কেউ যোগ করা হয়নি।</p>}
  </div>;
}

function Channel({ title, hint, icon: Icon, on, onToggle, warn, children }: { title: string; hint: string; icon: typeof Mail; on: boolean; onToggle: (v: boolean) => void; warn?: string; children: ReactNode }) {
  return <div className={`space-y-4 rounded-2xl border p-4 ${on ? "border-primary/50 bg-primary/5" : "border-border"}`}>
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Icon className="h-5 w-5" /></span>
        <div className="min-w-0"><p className="font-semibold">{title}</p><p className="text-xs text-muted-foreground">{hint}</p></div></div>
      <div className="flex items-center gap-2"><span className="text-xs font-medium">{on ? "চালু" : "বন্ধ"}</span><Switch aria-label={`${title} অ্যালার্ট`} checked={on} onCheckedChange={onToggle} /></div>
    </div>
    {on && warn && <p className="flex items-start gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{warn}</p>}
    {children}
  </div>;
}

/** Who on the team is told when a student's enrolment completes: email, WhatsApp and SMS, each switched on or off on its own. */
export function StaffEmailSettings() {
  const { data } = useSuspenseQuery(staffEmailSettingsQuery());
  const [config, setConfig] = useState(data);
  const save = useServerFn(saveStaffEmailSettings);
  const qc = useQueryClient();
  const wa = config.whatsapp ?? EMPTY;
  const sms = config.sms ?? EMPTY;
  const ready = config.ready ?? { email: true, sms: true, whatsapp: true };
  const setWa = (p: Partial<Phones>) => setConfig({ ...config, whatsapp: { ...wa, ...p } });
  const setSms = (p: Partial<Phones>) => setConfig({ ...config, sms: { ...sms, ...p } });
  const mutation = useMutation({
    mutationFn: () => save({ data: config }),
    onSuccess: (result) => { setConfig(result); qc.setQueryData(staffEmailSettingsQuery().queryKey, result); qc.invalidateQueries({ queryKey: ["admin", "comms"] }); toast.success("অ্যাডমিন অ্যালার্ট সেভ হয়েছে"); },
    onError: (error: Error) => toast.error(parseZod(error.message)),
  });
  const emailOk = (v: string) => staffEmailSchema.safeParse({ ...config, enabled: false, recipients: [v] }).success;
  const addTo = (k: "whatsapp" | "sms", v: string) => { const set = k === "whatsapp" ? setWa : setSms; const cur = (k === "whatsapp" ? wa : sms).numbers; const n = v.replace(/\D/g, "").replace(/^88/, ""); if (!cur.includes(n)) set({ numbers: [...cur, n] }); };

  return <Section title="অ্যাডমিন এনরোলমেন্ট অ্যালার্ট" description="কোনো স্টুডেন্টের এনরোলমেন্ট সম্পন্ন হলে (ফ্রি, পেমেন্ট বা ম্যানুয়াল) নিচের চালু করা মাধ্যমগুলোতে সবাইকে জানানো হবে। প্রতিটা মাধ্যম আলাদাভাবে চালু/বন্ধ করা যায়।">
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
      <Channel title="WhatsApp" hint="একাধিক অ্যাডমিন নাম্বারে মেসেজ যাবে" icon={MessageCircle} on={wa.enabled} onToggle={(enabled) => setWa({ enabled })}
        warn={ready.whatsapp ? undefined : "WhatsApp পাঠানো এখনো চালু নেই। আগে WhatsApp সেটিংসে গিয়ে নাম্বার কানেক্ট করে ‘চালু’ করুন, নাহলে মেসেজ যাবে না।"}>
        <RecipientList id="staff-wa-number" label="অ্যাডমিন WhatsApp নাম্বার (সর্বোচ্চ ১০টি)" icon={MessageCircle} items={wa.numbers} placeholder="01XXXXXXXXX" type="tel" inputMode="tel" validate={(v) => BD_MOBILE.test(v.replace(/[\s-]/g, ""))} invalidMsg="সঠিক মোবাইল নাম্বার দিন, যেমন 01712345678।"
          onAdd={(v) => addTo("whatsapp", v.replace(/[\s-]/g, ""))} onRemove={(v) => setWa({ numbers: wa.numbers.filter((x: string) => x !== v) })} />
        <div className="space-y-2"><Label htmlFor="staff-wa-message">WhatsApp মেসেজ</Label><Textarea id="staff-wa-message" rows={6} value={wa.message} onChange={(e) => setWa({ message: e.target.value })} maxLength={4000} />
          <p className="text-xs text-muted-foreground">ব্যবহার করা যাবে: {"{{student_name}} {{student_phone}} {{student_email}} {{item}} {{source}} {{url}}"}</p></div>
      </Channel>

      <Channel title="ইমেল" hint="একাধিক ইমেল ঠিকানায় যাবে" icon={Mail} on={config.enabled} onToggle={(enabled) => setConfig({ ...config, enabled })}
        warn={ready.email ? undefined : "ইমেল (SMTP) সেটআপ করা নেই। Email settings-এ গিয়ে সেট করুন।"}>
        <RecipientList id="staff-alert-email" label="অ্যাডমিন / স্টাফ ইমেল" icon={Mail} items={config.recipients} placeholder="staff@yourdomain.com" type="email" inputMode="email" validate={emailOk} invalidMsg="সঠিক ইমেল ঠিকানা দিন।"
          onAdd={(v) => { const e = v.toLowerCase(); if (!config.recipients.includes(e)) setConfig({ ...config, recipients: [...config.recipients, e] }); }} onRemove={(v) => setConfig({ ...config, recipients: config.recipients.filter((x: string) => x !== v) })} />
        <div className="space-y-2"><Label htmlFor="staff-alert-subject">ইমেল সাবজেক্ট</Label><Input id="staff-alert-subject" value={config.subject} onChange={(event) => setConfig({ ...config, subject: event.target.value })} maxLength={300} /></div>
        <div className="space-y-2"><Label htmlFor="staff-alert-message">ইমেল মেসেজ</Label><Textarea id="staff-alert-message" rows={7} value={config.message} onChange={(event) => setConfig({ ...config, message: event.target.value })} maxLength={20000} /></div>
      </Channel>

      <Channel title="SMS" hint="এখন SMS সার্ভিস না থাকলে বন্ধ রাখুন" icon={MessageSquareText} on={sms.enabled} onToggle={(enabled) => setSms({ enabled })}
        warn={ready.sms ? undefined : "SMS সার্ভিস (BulkSMS BD) সেট করা নেই, তাই চালু করলেও SMS যাবে না। SMS settings-এ কী দিন।"}>
        <RecipientList id="staff-sms-number" label="অ্যাডমিন SMS নাম্বার (সর্বোচ্চ ১০টি)" icon={MessageSquareText} items={sms.numbers} placeholder="01XXXXXXXXX" type="tel" inputMode="tel" validate={(v) => BD_MOBILE.test(v.replace(/[\s-]/g, ""))} invalidMsg="সঠিক মোবাইল নাম্বার দিন, যেমন 01712345678।"
          onAdd={(v) => addTo("sms", v.replace(/[\s-]/g, ""))} onRemove={(v) => setSms({ numbers: sms.numbers.filter((x: string) => x !== v) })} />
        <div className="space-y-2"><Label htmlFor="staff-sms-message">SMS মেসেজ</Label><Textarea id="staff-sms-message" rows={3} value={sms.message} onChange={(e) => setSms({ message: e.target.value })} maxLength={1000} /></div>
      </Channel>

      <Button type="submit" disabled={mutation.isPending}><Save />{mutation.isPending ? "সেভ হচ্ছে…" : "অ্যালার্ট সেভ করুন"}</Button>
    </form>
  </Section>;
}
