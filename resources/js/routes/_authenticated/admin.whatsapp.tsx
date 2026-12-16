import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Loader2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { WhatsAppBulk } from "@/components/admin/WhatsAppBulk";
import { connectWhatsapp, disconnectWhatsapp, saveWhatsappSettings, sendWhatsappTest, whatsappOverviewQuery, type WaConfig, type WaStatus } from "@/lib/whatsapp.functions";

export const Route = createFileRoute("/_authenticated/admin/whatsapp")({
  head: () => ({ meta: [{ title: "WhatsApp — Hatmee Admin" }, { name: "robots", content: "noindex" }] }),
  component: WhatsAppPage,
});

function WhatsAppPage() {
  const q = useQuery({ ...whatsappOverviewQuery(), refetchInterval: (query) => (query.state.data?.status.state === "connected" ? 15_000 : 3_000) });
  const [cfg, setCfg] = useState<WaConfig | null>(null);
  useEffect(() => { if (q.data && !cfg) setCfg(q.data.config); }, [q.data, cfg]);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (c: WaConfig) => saveWhatsappSettings(c),
    onSuccess: (c) => { setCfg(c); qc.invalidateQueries({ queryKey: ["admin", "whatsapp"] }); qc.invalidateQueries({ queryKey: ["whatsapp-public"] }); toast.success("Saved"); },
    onError: (e: Error) => toast.error(e.message),
  });
  if (q.isError) return <p className="text-sm">{(q.error as Error).message}</p>;
  if (!q.data || !cfg) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const saved = q.data.config;
  const toggle = (key: "otp_reset" | "otp_register", title: string, hint: string) => (
    <div className="flex items-start justify-between gap-4">
      <div><Label htmlFor={`wa-${key}`}>{title}</Label><p className="mt-1 text-xs text-muted-foreground">{hint}</p></div>
      <Switch id={`wa-${key}`} checked={cfg[key]} onCheckedChange={(v) => setCfg({ ...cfg, [key]: v })} />
    </div>
  );
  return <div className="max-w-3xl space-y-5">
    <div><h1 className="text-2xl font-bold">WhatsApp</h1><p className="mt-1 text-sm text-muted-foreground">Send enrollment, payment and support messages to students from your own WhatsApp number.</p></div>

    <Card><CardHeader><CardTitle className="text-base">Connection</CardTitle></CardHeader><CardContent>
      {!saved.enabled ? <div className="space-y-3">
        <p className="text-sm">WhatsApp is turned off.</p>
        <Button disabled={save.isPending} onClick={() => save.mutate({ ...saved, enabled: true })}>Turn on WhatsApp</Button>
        <p className="text-xs text-muted-foreground">This uses WhatsApp's "Linked devices", which is not an official business API. WhatsApp can block a number that sends a lot of messages, so use a separate number and keep bulk messages slow and few.</p>
      </div> : <Connection status={q.data.status} />}
    </CardContent></Card>

    {saved.enabled && <>
      {q.data.status.state === "connected" && <TestMessage />}
      <WhatsAppBulk dailyLimit={saved.daily_limit} />
      <Card><CardHeader><CardTitle className="text-base">Automatic messages</CardTitle></CardHeader><CardContent className="space-y-5">
        <p className="text-xs text-muted-foreground">These go in addition to your email and SMS. Words inside {"{{ }}"} are filled in automatically.</p>
        {Object.entries(cfg.events).map(([key, e]) => <div key={key} className="space-y-2 border-b border-border pb-4 last:border-0">
          <div className="flex items-center justify-between gap-3"><Label htmlFor={`wa-ev-${key}`}>{e.label}</Label><Switch id={`wa-ev-${key}`} checked={e.on} onCheckedChange={(v) => setCfg({ ...cfg, events: { ...cfg.events, [key]: { ...e, on: v } } })} /></div>
          {e.on && <details><summary className="cursor-pointer text-xs text-primary">Edit message</summary>
            <Textarea className="mt-2" rows={7} maxLength={2000} aria-label={`${e.label} message`} value={e.body} onChange={(x) => setCfg({ ...cfg, events: { ...cfg.events, [key]: { ...e, body: x.target.value } } })} />
          </details>}
        </div>)}
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Verification codes (OTP)</CardTitle></CardHeader><CardContent className="space-y-5">
        {toggle("otp_reset", "Password reset by WhatsApp code", "Students can reset a forgotten password with a 6-digit code sent to their mobile number. Staff accounts are excluded.")}
        {toggle("otp_register", "Verify mobile number at registration", "New students enter a 6-digit code before their account is created. If a code cannot be delivered, registration continues without it.")}
      </CardContent></Card>
      <Card><CardHeader><CardTitle className="text-base">Safety</CardTitle></CardHeader><CardContent className="space-y-4">
        <div className="space-y-2"><Label htmlFor="wa-limit">Most messages per day (automatic and bulk)</Label><Input id="wa-limit" type="number" min={1} max={2000} value={cfg.daily_limit} onChange={(e) => setCfg({ ...cfg, daily_limit: Number(e.target.value) })} /></div>
        <div className="flex items-start justify-between gap-4"><div><Label htmlFor="wa-enabled">WhatsApp turned on</Label><p className="mt-1 text-xs text-muted-foreground">Turn off to stop all WhatsApp messages. Email and SMS are not affected.</p></div><Switch id="wa-enabled" checked={cfg.enabled} onCheckedChange={(v) => setCfg({ ...cfg, enabled: v })} /></div>
      </CardContent></Card>
      <Button disabled={save.isPending} onClick={() => save.mutate(cfg)}>{save.isPending ? "Saving…" : "Save settings"}</Button>
      <Recent rows={q.data.messages} />
    </>}
  </div>;
}

function Connection({ status }: { status: WaStatus }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin", "whatsapp"] });
  const connect = useMutation({ mutationFn: connectWhatsapp, onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
  const disconnect = useMutation({ mutationFn: disconnectWhatsapp, onSuccess: () => { toast.success("WhatsApp disconnected"); refresh(); }, onError: (e: Error) => toast.error(e.message) });
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    if (!status.qr) return void setSvg(null);
    let live = true;
    void import("qrcode").then((m) => m.toString(status.qr!, { type: "svg", margin: 2, width: 260 })).then((s) => { if (live) setSvg(s); });
    return () => { live = false; };
  }, [status.qr]);

  if (status.state === "connected") return <div className="flex flex-wrap items-center justify-between gap-3">
    <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="h-5 w-5 text-success" />Connected{status.phone ? ` as +${status.phone}` : ""}</p>
    <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" size="sm" disabled={disconnect.isPending}>Disconnect</Button></AlertDialogTrigger>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Disconnect this WhatsApp number?</AlertDialogTitle><AlertDialogDescription>Automatic messages will stop until you scan a QR code again.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => disconnect.mutate()}>Disconnect</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
  if (status.state === "qr" && svg) return <div className="space-y-3">
    <div className="mx-auto w-fit rounded-lg bg-white p-2" dangerouslySetInnerHTML={{ __html: svg }} aria-label="WhatsApp QR code" />
    <ol className="list-decimal space-y-1 pl-5 text-sm"><li>Open WhatsApp on the phone with your academy number</li><li>Go to <b>Settings → Linked devices → Link a device</b></li><li>Point the camera at this code</li></ol>
  </div>;
  if (status.state === "connecting" || status.state === "qr") return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Connecting to WhatsApp…</p>;
  if (status.state === "offline") return <div className="space-y-2"><p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Starting the WhatsApp service…</p><p className="text-xs text-muted-foreground">This can take about a minute. The page updates by itself.</p></div>;
  return <div className="space-y-3">
    <p className="text-sm">{status.state === "logged_out" ? "WhatsApp signed this device out. Scan a new QR code to connect again." : "No WhatsApp number is connected yet."}</p>
    <Button disabled={connect.isPending} onClick={() => connect.mutate()}><QrCode className="h-4 w-4" />Show QR code</Button>
  </div>;
}

function TestMessage() {
  const [phone, setPhone] = useState("");
  const m = useMutation({ mutationFn: () => sendWhatsappTest(phone), onSuccess: () => toast.success("Test message sent"), onError: (e: Error) => toast.error(e.message) });
  return <Card><CardHeader><CardTitle className="text-base">Send a test message</CardTitle></CardHeader><CardContent>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <Input type="tel" aria-label="Mobile number" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Button type="submit" disabled={m.isPending || !phone.trim()}>{m.isPending ? "Sending…" : "Send"}</Button>
    </form>
  </CardContent></Card>;
}

const STATUS: Record<string, string> = { queued: "Waiting", sending: "Sending", sent: "Sent", failed: "Failed", no_whatsapp: "Not on WhatsApp", expired: "Expired" };
function Recent({ rows }: { rows: { id: string; kind: string; phone: string; status: string; created_at: string }[] }) {
  return <Card><CardHeader><CardTitle className="text-base">Recent messages</CardTitle></CardHeader><CardContent>
    {rows.length ? <ul className="divide-y divide-border text-sm">{rows.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>+{r.phone} <span className="text-xs text-muted-foreground">· {r.kind.replaceAll("_", " ")}</span></span><Badge variant="outline">{STATUS[r.status] ?? r.status}</Badge></li>)}</ul> : <p className="text-sm text-muted-foreground">No messages yet.</p>}
  </CardContent></Card>;
}
