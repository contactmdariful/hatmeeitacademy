import { sp, type SearchRaw } from "@/lib/search-params";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { registerAccount } from "@/lib/auth.functions";
import { signUpSchema, type SignUpInput } from "@/lib/validation";
import { track } from "@/components/site/Tracking";
import { AuthLayout } from "@/components/site/AuthLayout";

const searchSchema = (s: SearchRaw) => ({ redirect: sp.str(s.redirect) });

export const Route = createFileRoute("/register")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Create your account — Hatmee IT Academy" },
      { name: "description", content: "Join Hatmee IT Academy free — create your account with your name, email, mobile number and a password." },
      { property: "og:title", content: "Create your account — Hatmee IT Academy" },
      { property: "og:description", content: "Start learning with Hatmee IT Academy." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RegisterPage,
});

function safeRedirect(r?: string) {
  return r && r.startsWith("/") && !r.startsWith("//") ? r : "/dashboard";
}

function RegisterPage() {
  const { redirect } = Route.useSearch();
  const navigate = useNavigate();
  const register = useServerFn(registerAccount);
  const form = useForm<SignUpInput>({ resolver: zodResolver(signUpSchema) });
  const [otpFor, setOtpFor] = useState<string | null>(null);
  const [otp, setOtp] = useState("");

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      let ref = ""; try { ref = localStorage.getItem("hatmee_ref") ?? ""; } catch { /* storage blocked */ }
      const code = otpFor === values.phone ? otp.trim() : "";
      const res = (await register({ data: { ...values, ref, otp: code } as typeof values })) as { ok: boolean; email: string; error?: string; otpRequired?: boolean };
      if (!res.ok) {
        if (res.otpRequired) {
          setOtpFor(values.phone);
          if (!res.error) return void toast.success("We sent a 6-digit code to your mobile number.");
        }
        return void toast.error(res.error);
      }
      const { error } = await supabase.auth.signInWithPassword({ email: res.email, password: values.password });
      if (error) return void toast.error("Account created. Please sign in.");
      track("CompleteRegistration", { content_name: "register" });
      toast.success("Your account is ready!");
      navigate({ to: safeRedirect(redirect), replace: true });
    } catch {
      toast.error("Please check the details and try again.");
    }
  });

  const errs = form.formState.errors;
  const field = (id: keyof SignUpInput, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} {...form.register(id)} />
      {errs[id] && <p className="text-xs text-destructive">{errs[id]?.message}</p>}
    </div>
  );

  return (
    <AuthLayout title={<>Start your journey to <span className="text-primary">business growth.</span></>} text="Create your free account in a minute — learn practical skills, track your progress and earn certificates.">
          <h2 className="text-2xl font-bold">Create your account</h2>
          <p className="mt-1 text-sm text-muted-foreground">Free to join. No verification needed.</p>

          <form method="post" onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            {field("fullName", "Full name", { autoComplete: "name" })}
            {field("email", "Email", { type: "email", autoComplete: "email" })}
            {field("phone", "Mobile number", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "01XXXXXXXXX" })}
            {field("password", "Password", { type: "password", autoComplete: "new-password", placeholder: "At least 8 characters" })}
            {otpFor && <div className="space-y-2">
              <Label htmlFor="otp">6-digit code from WhatsApp</Label>
              <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
              <p className="text-xs text-muted-foreground">Sent to {otpFor}. No code? Leave this empty and press the button again after a minute.</p>
            </div>}
            <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? "Creating account…" : "Create account"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" search={{ redirect }} className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </p>
    </AuthLayout>
  );
}
