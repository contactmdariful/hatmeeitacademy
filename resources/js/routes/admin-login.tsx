import { useState } from "react";
import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { signInWithIdentifier } from "@/lib/auth.functions";
import { OtpField } from "@/components/security/OtpField";
import { queryKeys } from "@/lib/query-keys";
import { siteSettingsQuery } from "@/lib/site.functions";
import { Logo } from "@/components/site/Logo";
import { usePreloadHome } from "@/hooks/use-preload-home";

export const Route = createFileRoute("/admin-login")({
  validateSearch: (s: SearchRaw) => ({ redirect: sp.str(s.redirect) }),
  head: () => ({
    meta: [
      { title: "Admin sign in — Hatmee IT Academy" },
      { name: "description", content: "Secure sign-in for Hatmee IT Academy staff and administrators." },
      { property: "og:title", content: "Admin sign in — Hatmee IT Academy" },
      { property: "og:description", content: "Staff-only access to the Hatmee admin panel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLoginPage,
});

const schema = z.object({
  identifier: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

function safeAdminRedirect(r?: string) {
  return r && r.startsWith("/admin") && !r.startsWith("//") ? r : "/admin";
}

function AdminLoginPage() {
  const { redirect } = Route.useSearch();
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  usePreloadHome();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const signIn = useServerFn(signInWithIdentifier);
  const [otp, setOtp] = useState<string | null>(null);
  const form = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  const errs = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await signIn({ data: { ...values, portal: "admin", ...(otp ? { otp } : {}) } });
      if (!res.ok) {
        if (res.twoFactor) {
          if (otp === null) { setOtp(""); return void toast.message(res.error); }
          setOtp("");
        }
        return void toast.error(res.error);
      }
      const me = res.access;
      if (!["super_admin", "staff"].includes(me.accessType) || !me.permissions.includes("dashboard.view")) {
        return void toast.error("This account does not have admin access. Students should use the regular sign-in page.");
      }
      // Store verified access before the session starts so the panel opens without a second check.
      qc.setQueryData(queryKeys.myAccess, me);
      const { error } = await supabase.auth.setSession({ access_token: res.access_token, refresh_token: res.refresh_token });
      if (error) { qc.removeQueries({ queryKey: queryKeys.myAccess }); return void toast.error("Could not start your session. Please try again."); }
      toast.success("Welcome to the admin panel");
      navigate({ to: safeAdminRedirect(redirect), replace: true });
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
  });

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-stage px-4 py-12">
      <div className="pointer-events-none absolute inset-0 bg-glow" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo logoUrl={settings.logo_url} name={settings.site_name} /></div>
        <div className="rounded-3xl border border-primary/20 bg-card surface-glass p-8 shadow-glow">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl icon-warm">
            <ShieldCheck className="h-7 w-7 text-primary" />
          </div>
          <h1 className="mt-5 text-center text-2xl font-bold">Admin sign in</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">Staff and administrators only.</p>
          <form method="post" onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="admin-email">Work email</Label>
              <Input id="admin-email" type="email" autoComplete="username" placeholder="admin@email.com" {...form.register("identifier")} />
              {errs.identifier && <p className="text-xs text-destructive">{errs.identifier.message}</p>}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="admin-password">Password</Label>
                <Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link>
              </div>
              <Input id="admin-password" type="password" autoComplete="current-password" {...form.register("password")} />
              {errs.password && <p className="text-xs text-destructive">{errs.password.message}</p>}
            </div>
            {otp !== null && <OtpField value={otp} onChange={setOtp} />}
            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              <Lock className="h-4 w-4" />{form.formState.isSubmitting ? "Checking access…" : "Sign in to admin"}
            </Button>
          </form>
          <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" /> Every admin sign-in is checked against staff permissions.
          </p>
        </div>
        <div className="mt-6 flex justify-center">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Student sign in</Link>
        </div>
      </div>
    </div>
  );
}
