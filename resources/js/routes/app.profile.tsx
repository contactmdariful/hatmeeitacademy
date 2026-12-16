import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Award, ChevronRight, KeyRound, LogOut, Moon, ShieldCheck, Smartphone, Sun, Trash2 } from "lucide-react";
import { AppShell, requireAppSession } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { myAccessQuery } from "@/lib/access.functions";
import { learnq } from "@/lib/learning.functions";
import { changeMyPassword, changePasswordSchema } from "@/lib/account.functions";
import { submitContact } from "@/lib/public.functions";
import { getAppTheme, openExternal, setAppTheme, type AppTheme } from "@/lib/app-mode";
import { useSignOut } from "@/hooks/use-sign-out";

export const Route = createFileRoute("/app/profile")({
  beforeLoad: requireAppSession,
  head: () => ({ meta: [{ title: "Profile" }, { name: "robots", content: "noindex" }] }),
  component: AppProfile,
});

const themes: { v: AppTheme; label: string; icon: typeof Sun }[] = [
  { v: "system", label: "Auto", icon: Smartphone },
  { v: "light", label: "Light", icon: Sun },
  { v: "dark", label: "Dark", icon: Moon },
];
const row = "flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-medium";

function AppProfile() {
  const { data } = useQuery(myAccessQuery());
  const certs = useQuery(learnq.certificates());
  const signOut = useSignOut();
  const [theme, setTheme] = useState(getAppTheme);
  const [open, setOpen] = useState<"certs" | "password" | "delete" | null>(null);
  const [pw, setPw] = useState({ currentPassword: "", password: "", confirmPassword: "" });
  const [busy, setBusy] = useState(false);
  const change = useServerFn(changeMyPassword);
  const contact = useServerFn(submitContact);
  const toggle = (k: typeof open) => setOpen(open === k ? null : k);
  const name = data?.profile.full_name || "Student";

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = changePasswordSchema.safeParse(pw);
    if (!parsed.success) return void toast.error(parsed.error.issues[0]?.message ?? "Password ঠিক নেই");
    setBusy(true);
    try {
      await change({ data: parsed.data });
      toast.success("Password বদলানো হয়েছে");
      setPw({ currentPassword: "", password: "", confirmPassword: "" });
      setOpen(null);
    } catch (err) { toast.error(err instanceof Error ? err.message : "বদলানো যায়নি"); }
    finally { setBusy(false); }
  };
  const requestDelete = async () => {
    if (!data?.profile.email) return void toast.error("Account-এ email নেই। Academy-তে যোগাযোগ করুন।");
    setBusy(true);
    try {
      await contact({ data: { name, email: data.profile.email, phone: data.profile.phone ?? "", category: "technical", message: "Account deletion request (sent from the Android app). Please delete this student account and its personal data." } });
      toast.success("Request পাঠানো হয়েছে। Academy আপনার account মুছে দেবে।");
      setOpen(null);
    } catch (err) { toast.error(err instanceof Error ? err.message : "Request পাঠানো যায়নি"); }
    finally { setBusy(false); }
  };

  return (
    <AppShell>
      <div className="flex flex-col items-center pt-4 text-center">
        {data?.profile.avatar_url
          ? <img src={data.profile.avatar_url} alt="" className="h-20 w-20 rounded-full object-cover" />
          : <span className="grid h-20 w-20 place-items-center rounded-full bg-primary-soft text-2xl font-bold text-primary">{name.slice(0, 1).toUpperCase()}</span>}
        <h1 className="mt-3 text-lg font-bold">{name}</h1>
        <p className="text-xs text-muted-foreground">{data?.profile.email}</p>
        {data?.profile.phone && <p className="text-xs text-muted-foreground">{data.profile.phone}</p>}
      </div>

      <h2 className="mt-7 text-xs font-semibold text-muted-foreground">Theme</h2>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-2xl border border-border bg-card p-1">
        {themes.map((t) => (
          <button key={t.v} type="button" aria-pressed={theme === t.v} onClick={() => { setTheme(t.v); setAppTheme(t.v); }}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold ${theme === t.v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
            <t.icon className="h-4 w-4" />{t.label}
          </button>
        ))}
      </div>

      <div className="mt-6 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        <div>
          <button type="button" className={row} aria-expanded={open === "certs"} onClick={() => toggle("certs")}><Award className="h-5 w-5 text-primary" /><span className="flex-1">আমার certificate</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></button>
          {open === "certs" && <div className="space-y-2 px-4 pb-4">
            {(certs.data ?? []).filter((c: { revoked: boolean }) => !c.revoked).map((c: { code: string; course_title: string }) => (
              <button type="button" key={c.code} onClick={() => openExternal(`/certificates/${c.code}`)} className="block w-full rounded-xl bg-muted px-3 py-2.5 text-left text-xs">{c.course_title}</button>
            ))}
            {!certs.isPending && !(certs.data ?? []).length && <p className="text-xs text-muted-foreground">Course শেষ করলে certificate এখানে আসবে।</p>}
          </div>}
        </div>
        <div>
          <button type="button" className={row} aria-expanded={open === "password"} onClick={() => toggle("password")}><KeyRound className="h-5 w-5 text-primary" /><span className="flex-1">Password বদলান</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></button>
          {open === "password" && <form onSubmit={savePassword} className="space-y-2 px-4 pb-4" noValidate>
            <Input type="password" autoComplete="current-password" placeholder="এখনকার password" aria-label="এখনকার password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
            <Input type="password" autoComplete="new-password" placeholder="নতুন password" aria-label="নতুন password" value={pw.password} onChange={(e) => setPw({ ...pw, password: e.target.value })} />
            <Input type="password" autoComplete="new-password" placeholder="নতুন password আবার" aria-label="নতুন password আবার" value={pw.confirmPassword} onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })} />
            <Button className="w-full" disabled={busy}>Save</Button>
          </form>}
        </div>
        <button type="button" onClick={() => openExternal("/privacy")} className={row}><ShieldCheck className="h-5 w-5 text-primary" /><span className="flex-1">Privacy policy</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></button>
        <div>
          <button type="button" className={row} aria-expanded={open === "delete"} onClick={() => toggle("delete")}><Trash2 className="h-5 w-5 text-destructive" /><span className="flex-1">Account delete</span><ChevronRight className="h-4 w-4 text-muted-foreground" /></button>
          {open === "delete" && <div className="px-4 pb-4">
            <p className="text-xs leading-relaxed text-muted-foreground">Request পাঠালে Academy আপনার account আর ব্যক্তিগত তথ্য মুছে দেবে। আইনগত কারণে payment-এর হিসাব রাখা হতে পারে।</p>
            <Button variant="destructive" className="mt-3 w-full" disabled={busy || !data} onClick={requestDelete}>Delete request পাঠান</Button>
          </div>}
        </div>
      </div>

      <Button variant="outline" className="mt-6 h-12 w-full rounded-2xl bg-card bg-none" onClick={signOut}><LogOut className="mr-2 h-4 w-4" />Logout</Button>
    </AppShell>
  );
}
