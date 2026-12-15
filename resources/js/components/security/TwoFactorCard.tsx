import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, ShieldCheck, ShieldOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { twoFactorDisable, twoFactorEnable, twoFactorQuery, twoFactorSetup } from "@/lib/security.functions";

/** Turn on/off sign-in codes from an authenticator app (Google Authenticator, Authy, Microsoft Authenticator). */
export function TwoFactorCard() {
  const qc = useQueryClient();
  const status = useQuery(twoFactorQuery());
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pw, setPw] = useState("");
  useEffect(() => {
    if (!setup) return void setQr(null);
    void import("qrcode").then((m) => m.toString(setup.uri, { type: "svg", margin: 1, width: 200 })).then(setQr).catch(() => setQr(null));
  }, [setup]);
  const start = useMutation({ mutationFn: () => twoFactorSetup(), onSuccess: (r) => { setSetup(r); setCode(""); }, onError: (e: Error) => toast.error(e.message) });
  const enable = useMutation({
    mutationFn: () => twoFactorEnable(code),
    onSuccess: (r) => { setCodes(r.recovery_codes); setSetup(null); void qc.invalidateQueries({ queryKey: ["me", "two-factor"] }); toast.success("Two-step sign-in is on"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const disable = useMutation({
    mutationFn: () => twoFactorDisable(pw),
    onSuccess: () => { setPw(""); setCodes(null); void qc.invalidateQueries({ queryKey: ["me", "two-factor"] }); toast.success("Two-step sign-in is off"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const s = status.data;
  return <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="font-semibold flex items-center gap-2">{s?.enabled ? <ShieldCheck className="h-5 w-5 text-success" /> : <ShieldOff className="h-5 w-5 text-muted-foreground" />}Two-step sign-in</h2>
        <p className="text-sm text-muted-foreground mt-1">After your password, sign-in also asks for a 6-digit code from an authenticator app on your phone. Strongly recommended for admin accounts.</p>
      </div>
      {status.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <span className={`text-xs font-medium ${s?.enabled ? "text-success" : "text-muted-foreground"}`}>{s?.enabled ? "On" : "Off"}</span>}
    </div>

    {codes && <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-2">
      <p className="text-sm font-medium">Save these recovery codes now</p>
      <p className="text-xs text-muted-foreground">Each code works once if you lose your phone. They won't be shown again.</p>
      <pre className="grid grid-cols-2 gap-1 font-mono text-sm">{codes.map((c) => <span key={c}>{c}</span>)}</pre>
      <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { void navigator.clipboard?.writeText(codes.join("\n")); toast.success("Copied"); }}>Copy</Button><Button size="sm" variant="ghost" onClick={() => setCodes(null)}>I saved them</Button></div>
    </div>}

    {s && !s.enabled && !setup && <Button onClick={() => start.mutate()} disabled={start.isPending}>{start.isPending && <Loader2 className="animate-spin" />}Set up two-step sign-in</Button>}

    {setup && <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
      <div className="rounded-xl bg-white p-2 w-[216px] h-[216px] flex items-center justify-center">{qr ? <div className="w-full" dangerouslySetInnerHTML={{ __html: qr }} /> : <Loader2 className="animate-spin text-black" />}</div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); enable.mutate(); }}>
        <p className="text-sm">1. Scan the QR code with your authenticator app.<br />2. Enter the 6-digit code it shows.</p>
        <p className="text-xs text-muted-foreground break-all">Can't scan? Enter this key: <span className="font-mono text-foreground">{setup.secret}</span></p>
        <div className="space-y-1"><Label htmlFor="tf-code">Code</Label><Input id="tf-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="max-w-[160px] font-mono tracking-widest" /></div>
        <div className="flex gap-2"><Button type="submit" disabled={code.length !== 6 || enable.isPending}>{enable.isPending && <Loader2 className="animate-spin" />}Turn on</Button><Button type="button" variant="ghost" onClick={() => setSetup(null)}>Cancel</Button></div>
      </form>
    </div>}

    {s?.enabled && <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); disable.mutate(); }}>
      <p className="w-full text-xs text-muted-foreground">Recovery codes left: {s.recovery_left}. To turn it off, confirm your password.</p>
      <div className="space-y-1"><Label htmlFor="tf-pw">Password</Label><Input id="tf-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
      <Button type="submit" variant="outline" disabled={!pw || disable.isPending}>{disable.isPending && <Loader2 className="animate-spin" />}Turn off</Button>
    </form>}
  </section>;
}
