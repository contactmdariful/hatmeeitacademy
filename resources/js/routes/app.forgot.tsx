import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { requestPhoneReset, resetPasswordWithPhone, whatsappPublicQuery } from "@/lib/whatsapp.functions";

export const Route = createFileRoute("/app/forgot")({ component: AppForgot });

function AppForgot() {
  const { data: wa } = useQuery(whatsappPublicQuery());
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const phone = !!wa?.otpReset && mode === "phone";
  return (
    <div className="min-h-dvh bg-background px-6 pb-10 pt-4">
      <div className="mx-auto max-w-md">
        <Link to="/app/login" replace aria-label="Back" className="-ml-2 grid h-11 w-11 place-items-center rounded-full"><ArrowLeft className="h-5 w-5" /></Link>
        <span className="mt-6 grid h-16 w-16 place-items-center rounded-2xl bg-primary-soft text-primary"><KeyRound className="h-8 w-8" /></span>
        <h1 className="mt-5 text-2xl font-bold">Password ভুলে গেছেন?</h1>
        {wa?.otpReset && (
          <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {([["phone", "WhatsApp code"], ["email", "Email"]] as const).map(([k, label]) => (
              <button key={k} type="button" onClick={() => setMode(k)} className={`rounded-xl py-2.5 text-sm font-semibold ${mode === k ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{label}</button>
            ))}
          </div>
        )}
        {phone ? <ByPhone /> : <ByEmail />}
      </div>
    </div>
  );
}

function ByEmail() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return void toast.error("সঠিক email দিন");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) return void toast.error(error.message);
    setSent(true);
  };
  if (sent) return <p className="mt-6 rounded-2xl border border-border bg-card p-4 text-sm leading-relaxed">এই email-এ account থাকলে password বদলানোর link চলে গেছে। Inbox আর Spam দেখুন।</p>;
  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <div className="space-y-2"><Label htmlFor="fp-email">আপনার email</Label><Input id="fp-email" className="h-12 rounded-xl" type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <Button className="h-12 w-full rounded-xl text-base font-semibold" disabled={busy}>{busy ? "একটু অপেক্ষা করুন…" : "Link পাঠান"}</Button>
    </form>
  );
}

function ByPhone() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (!sent) {
        if (!phone.trim()) return void toast.error("Mobile number দিন");
        await requestPhoneReset(phone);
        setSent(true);
        return void toast.success("এই number-এ account থাকলে code যাচ্ছে");
      }
      if (code.length !== 6 || password.length < 8) return void toast.error("৬ সংখ্যার code আর অন্তত ৮ অক্ষরের password দিন");
      await resetPasswordWithPhone(phone, code, password);
      toast.success("Password বদলেছে। এবার login করুন।");
      navigate({ to: "/app/login", replace: true });
    } catch (err) { toast.error(err instanceof Error ? err.message : "হয়নি, আবার চেষ্টা করুন"); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <div className="space-y-2"><Label htmlFor="fp-phone">Mobile number</Label><Input id="fp-phone" className="h-12 rounded-xl" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" disabled={sent} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      {sent && <>
        <div className="space-y-2"><Label htmlFor="fp-code">৬ সংখ্যার code</Label><Input id="fp-code" className="h-12 rounded-xl" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></div>
        <div className="space-y-2"><Label htmlFor="fp-pass">নতুন password</Label><Input id="fp-pass" className="h-12 rounded-xl" type="password" maxLength={72} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
      </>}
      <Button className="h-12 w-full rounded-xl text-base font-semibold" disabled={busy}>{busy ? "একটু অপেক্ষা করুন…" : sent ? "Password বদলান" : "Code পাঠান"}</Button>
    </form>
  );
}
