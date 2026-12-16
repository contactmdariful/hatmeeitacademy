import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OtpField } from "@/components/security/OtpField";
import { supabase } from "@/integrations/supabase/client";
import { signInWithIdentifier } from "@/lib/auth.functions";
import { queryKeys } from "@/lib/query-keys";

export const Route = createFileRoute("/app/login")({
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) throw redirect({ to: "/app", replace: true });
  },
  head: () => ({ meta: [{ title: "Login — Hatmee iT Academy" }, { name: "robots", content: "noindex" }] }),
  component: AppLogin,
});

function AppLogin() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(60%_70%_at_50%_10%,rgba(245,140,11,0.28),transparent)]" />
      <div className="app-rise relative flex flex-col items-center px-6 pb-8 pt-16 text-center">
        <img src="/icons/app-logo.png" alt="" className="h-28 w-28" />
        <h1 className="mt-5 text-2xl font-bold">Hatmee iT Academy</h1>
        <p className="mt-1 text-sm text-muted-foreground">Login করে আপনার class দেখুন</p>
      </div>
      <div className="app-rise relative flex-1 rounded-t-[2rem] border-t border-border bg-card px-6 pb-10 pt-8" style={{ animationDelay: "120ms" }}>
        <div className="mx-auto max-w-md">
          <h2 className="text-xl font-bold">Student Login</h2>
          <LoginForm />
        </div>
      </div>
    </div>
  );
}

function PasswordInput({ value, onChange, autoComplete, id }: { value: string; onChange: (v: string) => void; autoComplete: string; id: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} className="h-12 rounded-xl pr-12" type={show ? "text" : "password"} autoComplete={autoComplete} autoCapitalize="none" value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" aria-label={show ? "Password লুকান" : "Password দেখুন"} onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground">{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
    </div>
  );
}

function LoginForm() {
  const signIn = useServerFn(signInWithIdentifier);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return void toast.error("Mobile বা email আর password দিন");
    setBusy(true);
    try {
      const res = await signIn({ data: { identifier: identifier.trim(), password, portal: "student", ...(otp ? { otp } : {}) } });
      if (!res.ok) {
        if (res.twoFactor) {
          if (otp === null) { setOtp(""); return void toast.message(res.error); }
          setOtp("");
        }
        return void toast.error(res.error);
      }
      if (res.accessType !== "student") return void toast.error("এই app শুধু student-দের জন্য। Website থেকে login করুন।");
      qc.setQueryData(queryKeys.myAccess, res.access);
      const { error } = await supabase.auth.setSession({ access_token: res.access_token, refresh_token: res.refresh_token });
      if (error) { qc.removeQueries({ queryKey: queryKeys.myAccess }); return void toast.error("Login করা গেল না। আবার চেষ্টা করুন।"); }
      navigate({ to: "/app", replace: true });
    } catch { toast.error("Internet দেখে আবার চেষ্টা করুন।"); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="app-id">Mobile number বা email</Label>
        <Input id="app-id" className="h-12 rounded-xl" autoComplete="username" autoCapitalize="none" placeholder="01XXXXXXXXX" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="app-pass">Password</Label>
          <Link to="/app/forgot" className="text-xs font-medium text-primary">Password ভুলে গেছেন?</Link>
        </div>
        <PasswordInput id="app-pass" autoComplete="current-password" value={password} onChange={setPassword} />
      </div>
      {otp !== null && <OtpField value={otp} onChange={setOtp} />}
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold" disabled={busy}>{busy ? "একটু অপেক্ষা করুন…" : "Login"}</Button>
    </form>
  );
}

