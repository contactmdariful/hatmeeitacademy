import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck, UserRound } from "lucide-react";
import { StudentShell } from "@/components/student/StudentShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { myAccessQuery, updateMyProfile } from "@/lib/access.functions";
import { profileUpdateSchema } from "@/lib/validation";
import { accountQuery, changeMyPassword, changePasswordSchema } from "@/lib/account.functions";
import { seoHead } from "@/lib/seo";
import { supabase } from "@/integrations/supabase/client";
import { useAuthEmail } from "@/hooks/use-auth-email";
import { AuthEmailStatus } from "@/components/site/AuthEmailStatus";
import { AdminShell } from "@/components/admin/AdminShell";
import {MentorShell} from "@/components/mentor/MentorShell";
import { dashboardPath } from "@/lib/access-rules";
import { whatsappPublicQuery } from "@/lib/whatsapp.functions";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => seoHead({ title: "Account settings", description: "Manage your profile, password and account verification.", path: "/settings", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(myAccessQuery()), context.queryClient.ensureQueryData(accountQuery())]),
  component: Settings,
});
function Settings() {
  const { data } = useSuspenseQuery(myAccessQuery());
  const { data: account } = useSuspenseQuery(accountQuery());
  const qc = useQueryClient();
  const save = useServerFn(updateMyProfile);
  const change = useServerFn(changeMyPassword);
  const verification = useAuthEmail();
  const profile = useForm<z.input<typeof profileUpdateSchema>>({ resolver: zodResolver(profileUpdateSchema), defaultValues: { fullName: data.profile.full_name, phone: data.profile.phone ?? "" } });
  const { data: wa } = useQuery(whatsappPublicQuery());
  const phoneChanged = (profile.watch("phone") ?? "").trim() !== (data.profile.phone ?? "");
  const password = useForm<z.input<typeof changePasswordSchema>>({ resolver: zodResolver(changePasswordSchema) });
  const saveProfile = profile.handleSubmit(async (v) => {
    try { const row = await save({ data: v }); qc.setQueryData(myAccessQuery().queryKey, { ...data, profile: row }); await qc.invalidateQueries({ queryKey: myAccessQuery().queryKey }); profile.setValue("currentPassword", ""); toast.success("Profile saved"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save profile"); }
  });
  const savePassword = password.handleSubmit(async (v) => {
    try { await change({ data: v }); password.reset(); await qc.invalidateQueries({ queryKey: accountQuery().queryKey }); toast.success("Password updated"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not update password"); }
  });
  const verify = async () => {
    await verification.request(() => supabase.auth.resend({ type: "signup", email: account.email, options: { emailRedirectTo: `${window.location.origin}/login?redirect=/settings` } }));
  };
  const Shell=data.accessType==="student"?StudentShell:data.accessType==="mentor"?MentorShell:AdminShell;
  return <Shell><div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <Link to={dashboardPath(data.accessType)} className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />My dashboard</Link>
    <h1 className="mt-5 text-3xl font-bold">Account settings</h1>
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_280px]">
      <div>
        <section><h2 className="flex items-center gap-2 text-xl font-semibold"><UserRound className="h-5 w-5 text-primary" />Personal details</h2>
          <form onSubmit={saveProfile} className="mt-5 space-y-4" noValidate>
            <div className="space-y-2"><Label htmlFor="account-email">Email address</Label><Input id="account-email" value={data.profile.email ?? ""} disabled /></div>
            <div className="space-y-2"><Label htmlFor="fullName">Full name</Label><Input id="fullName" maxLength={100} autoComplete="name" {...profile.register("fullName")} />{profile.formState.errors.fullName && <p className="text-xs text-destructive">{profile.formState.errors.fullName.message}</p>}</div>
            <div className="space-y-2"><Label htmlFor="phone">Mobile number</Label><Input id="phone" type="tel" maxLength={30} autoComplete="tel" {...profile.register("phone")} />{profile.formState.errors.phone && <p className="text-xs text-destructive">{profile.formState.errors.phone.message}</p>}</div>
            {wa?.otpReset && phoneChanged && <div className="space-y-2"><Label htmlFor="profile-password">Current password (needed to change your mobile number)</Label><Input id="profile-password" type="password" maxLength={72} autoComplete="current-password" {...profile.register("currentPassword")} /></div>}
            <Button disabled={profile.formState.isSubmitting}>{profile.formState.isSubmitting ? "Saving…" : "Save profile"}</Button>
          </form>
        </section>
        <section className="mt-10 border-t border-border pt-8"><h2 className="text-xl font-semibold">Change password</h2>
          <form onSubmit={savePassword} className="mt-5 space-y-4" noValidate>{([['currentPassword', 'Current password'], ['password', 'New password'], ['confirmPassword', 'Confirm new password']] as const).map(([key, label]) => <div key={key} className="space-y-2"><Label htmlFor={key}>{label}</Label><Input id={key} type="password" maxLength={72} autoComplete={key === "currentPassword" ? "current-password" : "new-password"} {...password.register(key)} />{password.formState.errors[key] && <p className="text-xs text-destructive">{password.formState.errors[key]?.message}</p>}</div>)}<Button disabled={password.formState.isSubmitting}>{password.formState.isSubmitting ? "Updating…" : "Update password"}</Button></form>
        </section>
      </div>
      <aside className="border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"><ShieldCheck className="h-7 w-7 text-primary" /><h2 className="mt-3 text-lg font-semibold">Account verification</h2>
        <dl className="mt-5 space-y-5 text-sm"><div><dt className="text-muted-foreground">Email status</dt><dd className="mt-1 font-medium">{account.emailConfirmed ? "Confirmed" : "Not confirmed"}</dd></div><div><dt className="text-muted-foreground">Mobile status</dt><dd className="mt-1 font-medium">{account.phoneConfirmed ? "Verified" : "Not verified"}</dd></div></dl>
        {!account.emailConfirmed && <>
          <AuthEmailStatus state={verification.state} requestedAt={verification.requestedAt} />
          <Button onClick={verify} disabled={verification.busy || verification.seconds > 0} variant="outline" className="mt-4">{verification.busy ? "Sending…" : verification.seconds > 0 ? `Resend in ${verification.seconds}s` : verification.requestedAt ? "Resend verification email" : "Verify email"}</Button>
          <Button onClick={async () => { try { await qc.invalidateQueries({ queryKey: accountQuery().queryKey }); } catch { toast.error("Could not check verification. Check your connection and try again."); } }} variant="ghost" className="mt-2">Check verification status</Button>
        </>}
        <p className="mt-5 text-xs leading-relaxed text-muted-foreground">Verification is optional. Your account remains active. Mobile verification is not currently available.</p>
        <Button asChild variant="ghost" className="mt-4"><Link to="/contact">Contact the Academy</Link></Button>
      </aside>
    </div>
  </div></Shell>;
}
