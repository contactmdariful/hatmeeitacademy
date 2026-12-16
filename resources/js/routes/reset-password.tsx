import { useQuery } from "@tanstack/react-query";
import { siteSettingsQuery } from "@/lib/site.functions";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/site/Logo";
import { rpc } from "@/shims/rpc";
import { supabase } from "@/integrations/supabase/client";
import { passwordSchema } from "@/lib/validation";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a new password — Hatmee IT Academy" },
      { name: "description", content: "Choose a new password for your account." },
      { property: "og:title", content: "Set new password — Hatmee IT Academy" },
      { property: "og:description", content: "Choose a new password for your account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { data: settings } = useQuery(siteSettingsQuery());
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    if (hash.has("error") || query.has("error")) setFailure("This reset link is invalid or expired. Request a new link and open the most recent email.");
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = passwordSchema.safeParse(pw);
    if (!r.success) return void toast.error(r.error.issues[0]?.message);
    if (pw !== confirm) return void toast.error("Passwords do not match");
    setBusy(true);
    setFailure("");
    try {
      const q = new URLSearchParams(window.location.search);
      let error: unknown = null;
      let twoFactor = false;
      try {
        const res = (await rpc("auth:resetPassword", { email: q.get("email") ?? "", token: q.get("token") ?? "", password: r.data })) as { twoFactor?: boolean } | null;
        twoFactor = !!res?.twoFactor;
        if (!twoFactor) await supabase.auth.setSession();
      } catch (e) { error = e; }
      if (!error && twoFactor) {
        toast.success("Password updated. Sign in with your new password and authenticator code.");
        navigate({ to: "/login", replace: true });
        return;
      }
      if (error) { setFailure("Your password could not be changed. This link may be invalid or expired. Request a new reset link, open the newest email and try again. If it still fails, contact the Academy."); return; }
      toast.success("Password updated");
      navigate({ to: "/dashboard", replace: true });
    } catch { setFailure("Could not connect. Check your internet connection and try again. If your link has expired, request a new reset link."); }
    finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form method="post" onSubmit={submit} className="w-full max-w-sm space-y-4">
        <Logo logoUrl={settings?.logo_url} name={settings?.site_name} imgClassName="h-12" />
        <h1 className="pt-4 text-2xl font-bold">Set a new password</h1>
        {failure && <p role="alert" className="border-l-2 border-destructive pl-3 text-sm text-destructive">{failure}</p>}
        <div className="space-y-2">
          <Label htmlFor="pw">New password</Label>
          <Input id="pw" type="password" maxLength={72} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <div className="space-y-2"><Label htmlFor="confirm">Confirm new password</Label><Input id="confirm" type="password" maxLength={72} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
        <Button className="w-full" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
        <Link to="/forgot-password" className="block text-sm text-primary">Request a new reset link</Link>
        <Link to="/contact" className="block text-sm text-primary">Contact the Academy</Link>
      </form>
    </div>
  );
}
