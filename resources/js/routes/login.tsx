import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Mail, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { signInWithIdentifier } from "@/lib/auth.functions";
import { OtpField } from "@/components/security/OtpField";
import { AuthLayout } from "@/components/site/AuthLayout";
import { destinationAllowed, type AccessType } from "@/lib/access-rules";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import { trackCustom } from "@/components/site/Tracking";

const searchSchema = (s: SearchRaw) => ({ redirect: sp.str(s.redirect), method: sp.oneOf(s.method, ["mobile", "email"] as const) });

export const Route = createFileRoute("/login")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in — Hatmee IT Academy" },
      { name: "description", content: "Sign in to Hatmee IT Academy with your mobile number or email and password." },
      { property: "og:title", content: "Sign in — Hatmee IT Academy" },
      { property: "og:description", content: "Access your courses, progress and support." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: LoginPage,
});

function safeRedirect(r?: string) {
  return r && r.startsWith("/") && !r.startsWith("//") ? r : "/dashboard";
}

function LoginPage() {
  const { redirect, method } = Route.useSearch();
  const navigate = useNavigate();
  const [tab, setTab] = useState<"mobile" | "email">(method ?? "mobile");
  const done = (type: AccessType, destination: string) => navigate({ to: type === "mentor" ? "/mentor" : destinationAllowed(type, safeRedirect(redirect)) ? safeRedirect(redirect) : destination, replace: true });

  return (
    <AuthLayout title={<>Welcome back to <span className="bg-gradient-cta bg-clip-text text-transparent">your learning.</span></>} text="Courses, progress, certificates and support — sign in with your mobile number or email.">
          <div className="text-center">
            <h2 className="text-3xl font-bold xl:text-4xl">Welcome <span className="bg-gradient-cta bg-clip-text text-transparent">back</span></h2>
            <p className="mt-2 text-sm text-muted-foreground">Sign in with your mobile number or email.</p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button variant="outline"
              type="button"
              onClick={() => setTab("mobile")}
              aria-pressed={tab === "mobile"}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                tab === "mobile" ? "border-primary bg-primary/5 text-primary ring-1 ring-primary" : "border-border text-muted-foreground hover:border-primary/50"
              }`}
            >
              <Smartphone className="h-4 w-4" /> Mobile
            </Button>
            <Button variant="outline"
              type="button"
              onClick={() => setTab("email")}
              aria-pressed={tab === "email"}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                tab === "email" ? "border-primary bg-primary/5 text-primary ring-1 ring-primary" : "border-border text-muted-foreground hover:border-primary/50"
              }`}
            >
              <Mail className="h-4 w-4" /> Email
            </Button>
          </div>

          <div className="mt-6">
            <SignInForm key={tab} mode={tab} onDone={done} />
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            New here?{" "}
            <Link to="/register" search={{ redirect }} className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
    </AuthLayout>
  );
}

function SignInForm({ mode, onDone }: { mode: "mobile" | "email"; onDone: (type: AccessType, destination: string) => void }) {
  const signIn = useServerFn(signInWithIdentifier);
  const [otp, setOtp] = useState<string | null>(null);
  const qc = useQueryClient();
  const schema = z.object({
    identifier:
      mode === "email"
        ? z.string().trim().toLowerCase().email("Enter a valid email address")
        : z.string().trim().min(11, "Enter your mobile number (01XXXXXXXXX)"),
    password: z.string().min(1, "Enter your password"),
  });
  const form = useForm<{ identifier: string; password: string }>({ resolver: zodResolver(schema) });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const res = await signIn({ data: { ...values, portal: "student", ...(otp ? { otp } : {}) } });
      if (!res.ok) {
        if (res.twoFactor) {
          if (otp === null) { setOtp(""); return void toast.message(res.error); }
          setOtp("");
        }
        return void toast.error(res.error);
      }
      // Store the access the server just verified before the session starts, so the
      // dashboard opens without a second check.
      qc.setQueryData(queryKeys.myAccess, res.access);
      const { error } = await supabase.auth.setSession({ access_token: res.access_token, refresh_token: res.refresh_token });
      if (error) { qc.removeQueries({ queryKey: queryKeys.myAccess }); return void toast.error("Could not start your session. Please try again."); }
      trackCustom("Login", { method: "password" });
      toast.success("Welcome back!");
      onDone(res.accessType, res.destination);
    } catch {
      toast.error("Something went wrong. Please try again.");
    }
  });

  const errs = form.formState.errors;
  return (
    <form method="post" onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="identifier">{mode === "email" ? "Email address" : "Mobile number"}</Label>
        <Input
          id="identifier"
          type={mode === "email" ? "email" : "tel"}
          inputMode={mode === "email" ? "email" : "tel"}
          autoComplete="username"
          placeholder={mode === "email" ? "you@email.com" : "01XXXXXXXXX"}
          {...form.register("identifier")}
        />
        {errs.identifier && <p className="text-xs text-destructive">{errs.identifier.message}</p>}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link>
        </div>
        <Input id="password" type="password" autoComplete="current-password" {...form.register("password")} />
        {errs.password && <p className="text-xs text-destructive">{errs.password.message}</p>}
      </div>
      {otp !== null && <OtpField value={otp} onChange={setOtp} />}
      <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Signing in…" : mode === "email" ? "Sign in with email" : "Sign in with mobile"}
      </Button>
    </form>
  );
}
