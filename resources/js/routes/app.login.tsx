import { sp, type SearchRaw } from "@/lib/search-params";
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
import { registerAccount, signInWithIdentifier } from "@/lib/auth.functions";
import { signUpSchema } from "@/lib/validation";
import { queryKeys } from "@/lib/query-keys";

export const Route = createFileRoute("/app/login")({
  validateSearch: (s: SearchRaw) => ({ mode: sp.oneOf(s.mode, ["register"] as const) }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) throw redirect({ to: "/app", replace: true });
  },
  head: () => ({ meta: [{ title: "Login — Hatmee iT Academy" }, { name: "robots", content: "noindex" }] }),
  component: AppLogin,
});

function AppLogin() {
  const { mode } = Route.useSearch();
  const register = mode === "register";
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[-9rem] h-80 w-80 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl" />
      <div className="app-rise relative flex flex-col items-center px-6 pb-6 pt-12 text-center">
        <img src="/icons/app-logo.png" alt="" className="h-24 w-24" />
        <h1 className="mt-4 text-2xl font-bold">Hatmee iT Academy</h1>
        <p className="mt-1 text-sm text-muted-foreground">{register ? "নতুন account খুলুন" : "Login করে আপনার class দেখুন"}</p>
      </div>
      <div className="app-rise relative flex-1 rounded-t-[2rem] border-t border-border bg-card px-6 pb-10 pt-6" style={{ animationDelay: "120ms" }}>
        <div className="mx-auto max-w-md">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1">
            {([[undefined, "Login"], ["register", "Registration"]] as const).map(([m, label]) => (
              <Link key={label} to="/app/login" search={{ mode: m }} replace className={`rounded-xl py-2.5 text-center text-sm font-semibold ${mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{label}</Link>
            ))}
          </div>
          {register ? <RegisterForm /> : <LoginForm />}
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
          <Link to="/forgot-password" className="text-xs font-medium text-primary">Password ভুলে গেছেন?</Link>
        </div>
        <PasswordInput id="app-pass" autoComplete="current-password" value={password} onChange={setPassword} />
      </div>
      {otp !== null && <OtpField value={otp} onChange={setOtp} />}
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold" disabled={busy}>{busy ? "একটু অপেক্ষা করুন…" : "Login"}</Button>
    </form>
  );
}

function RegisterForm() {
  const register = useServerFn(registerAccount);
  const navigate = useNavigate();
  const [v, setV] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [otpFor, setOtpFor] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = signUpSchema.safeParse(v);
    if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? "তথ্যগুলো দেখে নিন");
    setBusy(true);
    try {
      const code = otpFor === parsed.data.phone ? otp.trim() : "";
      const res = (await register({ data: { ...parsed.data, ref: "", otp: code } as typeof parsed.data })) as { ok: boolean; email: string; error?: string; otpRequired?: boolean };
      if (!res.ok) {
        if (res.otpRequired) {
          setOtpFor(parsed.data.phone);
          if (!res.error) return void toast.success("আপনার WhatsApp-এ ৬ সংখ্যার code গেছে");
        }
        return void toast.error(res.error);
      }
      const { error } = await supabase.auth.signInWithPassword({ email: res.email, password: parsed.data.password });
      if (error) { toast.success("Account হয়েছে। এবার login করুন।"); return void navigate({ to: "/app/login", search: { mode: undefined }, replace: true }); }
      navigate({ to: "/app", replace: true });
    } catch { toast.error("তথ্যগুলো দেখে আবার চেষ্টা করুন।"); }
    finally { setBusy(false); }
  };
  const field = (k: "fullName" | "email" | "phone", label: string, props: React.ComponentProps<typeof Input>) => (
    <div className="space-y-2">
      <Label htmlFor={`app-${k}`}>{label}</Label>
      <Input id={`app-${k}`} className="h-12 rounded-xl" {...props} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
    </div>
  );
  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      {field("fullName", "নাম", { autoComplete: "name" })}
      {field("phone", "Mobile number", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "01XXXXXXXXX" })}
      {field("email", "Email", { type: "email", autoComplete: "email", autoCapitalize: "none" })}
      <div className="space-y-2">
        <Label htmlFor="app-newpass">Password</Label>
        <PasswordInput id="app-newpass" autoComplete="new-password" value={v.password} onChange={(password) => setV({ ...v, password })} />
      </div>
      {otpFor && <div className="space-y-2">
        <Label htmlFor="app-otp">WhatsApp-এ আসা ৬ সংখ্যার code</Label>
        <Input id="app-otp" className="h-12 rounded-xl" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
      </div>}
      <Button type="submit" className="h-12 w-full rounded-xl text-base font-semibold" disabled={busy}>{busy ? "একটু অপেক্ষা করুন…" : "Account খুলুন"}</Button>
    </form>
  );
}
