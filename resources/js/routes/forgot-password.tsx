import { useQuery } from "@tanstack/react-query";
import { siteSettingsQuery } from "@/lib/site.functions";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { requestPhoneReset, resetPasswordWithPhone, whatsappPublicQuery } from "@/lib/whatsapp.functions";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/site/Logo";
import { supabase } from "@/integrations/supabase/client";
import { useAuthEmail } from "@/hooks/use-auth-email";
import { AuthEmailStatus } from "@/components/site/AuthEmailStatus";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset your password — Hatmee IT Academy" },
      { name: "description", content: "Get a link to reset your Hatmee IT Academy password." },
      { property: "og:title", content: "Reset password — Hatmee IT Academy" },
      { property: "og:description", content: "Recover access to your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ForgotPassword,
});

function ForgotPassword() {
  const { data: settings } = useQuery(siteSettingsQuery());
  const [email, setEmail] = useState("");
  const delivery = useAuthEmail();
  const [submittedEmail, setSubmittedEmail] = useState("");
  const { data: wa } = useQuery(whatsappPublicQuery());
  const [byPhone, setByPhone] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = z.string().trim().email().safeParse(email);
    if (!parsed.success) return void toast.error("Enter a valid email address");
    setSubmittedEmail(parsed.data);
    await delivery.request(() => supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${window.location.origin}/reset-password` }));
  };
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <Logo logoUrl={settings?.logo_url} name={settings?.site_name} imgClassName="h-12" />
        <h1 className="mt-8 text-2xl font-bold">Forgot your password?</h1>
          {wa?.otpReset && <div className="mt-6 grid grid-cols-2 gap-2">
            <Button type="button" variant={byPhone ? "outline" : "default"} onClick={() => setByPhone(false)}>Email</Button>
            <Button type="button" variant={byPhone ? "default" : "outline"} onClick={() => setByPhone(true)}>WhatsApp code</Button>
          </div>}
          {byPhone && wa?.otpReset ? <PhoneReset /> :
          <form method="post" onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">Account email</Label>
              <Input id="email" type="email" maxLength={255} autoComplete="email" disabled={delivery.busy} value={email} onChange={(e) => { setEmail(e.target.value); delivery.reset(); }} />
            </div>
            <AuthEmailStatus state={delivery.state} requestedAt={delivery.requestedAt} recovery />
            <Button className="w-full" disabled={delivery.busy || delivery.seconds > 0}>{delivery.busy ? "Sending…" : delivery.seconds > 0 ? `Resend in ${delivery.seconds}s` : submittedEmail === email.trim() ? "Resend reset link" : "Send reset link"}</Button>
          </form>}
        <Button asChild variant="link" className="mt-3 px-0"><Link to="/contact">Contact the Academy</Link></Button>
        <Link to="/login" className="mt-3 block text-sm text-primary hover:underline">Back to sign in</Link>
      </div>
    </div>
  );
}

function PhoneReset() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await requestPhoneReset(phone); setSent(true); toast.success("If this number has an account, a code is on its way."); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sent) return void send();
    setBusy(true);
    try {
      const r = await resetPasswordWithPhone(phone, code, password);
      toast.success(r.twoFactor ? "Password changed. Please sign in." : "Password changed.");
      if (r.twoFactor) navigate({ to: "/login", replace: true });
      else window.location.assign("/dashboard");
    } catch (err) { toast.error((err as Error).message); setBusy(false); }
  };
  return <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
    <div className="space-y-2"><Label htmlFor="pr-phone">Mobile number</Label><Input id="pr-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" disabled={sent} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
    {sent && <>
      <div className="space-y-2"><Label htmlFor="pr-code">6-digit code</Label><Input id="pr-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /></div>
      <div className="space-y-2"><Label htmlFor="pr-pass">New password</Label><Input id="pr-pass" type="password" maxLength={72} autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
    </>}
    <Button className="w-full" disabled={busy || !phone.trim() || (sent && (code.length !== 6 || password.length < 8))}>{busy ? "Please wait…" : sent ? "Change password" : "Send code"}</Button>
    {sent && <Button type="button" variant="link" className="px-0" onClick={() => { setSent(false); setCode(""); }}>Change number or get a new code</Button>}
  </form>;
}
