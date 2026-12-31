import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { siteSettingsQuery, updateSiteSettings } from "@/lib/site.functions";
import { siteSettingsSchema, type SiteSettingsInput } from "@/lib/validation";
import { queryKeys } from "@/lib/query-keys";
import { seoHead } from "@/lib/seo";
import { ThemeSettings } from "@/components/admin/ThemeSettings";
import { ImageField } from "@/components/admin/ImageField";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => seoHead({ title: "Site settings", description: "Manage Hatmee IT Academy branding and website settings.", path: "/admin/settings", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(siteSettingsQuery()),
  component: SettingsPage,
});

function SettingsPage() {
  const { data: s } = useSuspenseQuery(siteSettingsQuery());
  const qc = useQueryClient();
  const save = useServerFn(updateSiteSettings);
  const form = useForm<SiteSettingsInput>({
    resolver: zodResolver(siteSettingsSchema),
    defaultValues: {
      site_name: s.site_name,
      tagline: s.tagline,
      logo_url: s.logo_url ?? "",
      favicon_url: s.favicon_url ?? "",
      admin_logo_url: s.admin_logo_url ?? "",
      student_logo_url: s.student_logo_url ?? "",
      footer_text: s.footer_text,
    },
  });
  const m = useMutation({
    mutationFn: (v: SiteSettingsInput) => save({ data: v }),
    onSuccess: (row) => {
      qc.setQueryData(queryKeys.siteSettings, row);
      qc.invalidateQueries({ queryKey: queryKeys.auditLogs });
      toast.success("Settings saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const errs = form.formState.errors;
  const f = (k: keyof SiteSettingsInput, label: string, hint?: string) => (
    <div className="space-y-2">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} {...form.register(k)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {errs[k] && <p className="text-xs text-destructive">{errs[k]?.message}</p>}
    </div>
  );
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold">Website &amp; branding</h1>
      <div className="mt-2 flex flex-wrap gap-x-6"><Button asChild variant="link" className="px-0"><Link to="/admin/contact-settings">Contact settings</Link></Button><Button asChild variant="link" className="px-0"><Link to="/admin/seo-settings">SEO, Google verification &amp; link preview image</Link></Button></div>
      <form method="post" onSubmit={form.handleSubmit((v) => m.mutate(v))} className="mt-8 space-y-5">
        {f("site_name", "Academy name")}
        {f("tagline", "Tagline")}
        <div className="space-y-2">
          <Label htmlFor="logo_url">Logo</Label>
          <ImageField id="logo_url" value={form.watch("logo_url")} onChange={(v) => form.setValue("logo_url", v, { shouldDirty: true, shouldValidate: true })} />
          <p className="text-xs text-muted-foreground">Shown in the header, footer and login pages. Leave empty to show the name as text.</p>
          {errs.logo_url && <p className="text-xs text-destructive">{errs.logo_url.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="admin_logo_url">Admin panel logo</Label>
          <ImageField id="admin_logo_url" value={form.watch("admin_logo_url")} onChange={(v) => form.setValue("admin_logo_url", v, { shouldDirty: true, shouldValidate: true })} />
          <p className="text-xs text-muted-foreground">Shown at the top of the admin sidebar (white background). Use a dark or coloured logo. Leave empty to show the name as text.</p>
          {errs.admin_logo_url && <p className="text-xs text-destructive">{errs.admin_logo_url.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="student_logo_url">Student panel logo</Label>
          <ImageField id="student_logo_url" value={form.watch("student_logo_url")} onChange={(v) => form.setValue("student_logo_url", v, { shouldDirty: true, shouldValidate: true })} />
          <p className="text-xs text-muted-foreground">Shown at the top of the student and mentor sidebar (white background). Leave empty to show the name as text.</p>
          {errs.student_logo_url && <p className="text-xs text-destructive">{errs.student_logo_url.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="favicon_url">Favicon (browser tab icon)</Label>
          <ImageField id="favicon_url" value={form.watch("favicon_url")} onChange={(v) => form.setValue("favicon_url", v, { shouldDirty: true, shouldValidate: true })} />
          <p className="text-xs text-muted-foreground">Use a square PNG, 512×512 is best (it is also the app icon on phones). Leave empty for the Hatmee IT Academy icon.</p>
          {errs.favicon_url && <p className="text-xs text-destructive">{errs.favicon_url.message}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="footer_text">Footer text</Label>
          <Textarea id="footer_text" {...form.register("footer_text")} />
        </div>
        <Button type="submit" disabled={m.isPending}>{m.isPending ? "Saving…" : "Save settings"}</Button>
      </form>
      <ThemeSettings />
    </div>
  );
}
