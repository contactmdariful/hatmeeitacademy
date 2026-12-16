import { useQuery } from "@tanstack/react-query";
import { siteSettingsQuery } from "@/lib/site.functions";
import { createFileRoute, Link } from "@tanstack/react-router";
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
          <form method="post" onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">Account email</Label>
              <Input id="email" type="email" maxLength={255} autoComplete="email" disabled={delivery.busy} value={email} onChange={(e) => { setEmail(e.target.value); delivery.reset(); }} />
            </div>
            <AuthEmailStatus state={delivery.state} requestedAt={delivery.requestedAt} recovery />
            <Button className="w-full" disabled={delivery.busy || delivery.seconds > 0}>{delivery.busy ? "Sending…" : delivery.seconds > 0 ? `Resend in ${delivery.seconds}s` : submittedEmail === email.trim() ? "Resend reset link" : "Send reset link"}</Button>
          </form>
        <Button asChild variant="link" className="mt-3 px-0"><Link to="/contact">Contact the Academy</Link></Button>
        <Link to="/login" className="mt-3 block text-sm text-primary hover:underline">Back to sign in</Link>
      </div>
    </div>
  );
}
