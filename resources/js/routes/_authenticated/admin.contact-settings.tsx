import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Phone, MapPin, Save, ArrowUpRight, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { siteSettingsQuery, updateContactSettings } from "@/lib/site.functions";
import { contactSettingsSchema, type ContactSettingsInput } from "@/lib/validation";
import { queryKeys } from "@/lib/query-keys";
import { seoHead } from "@/lib/seo";
import { contactPageGroups, resolveContactPage } from "@/lib/contact-page";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export const Route = createFileRoute("/_authenticated/admin/contact-settings")({
  head: () => seoHead({ title: "Contact settings", description: "Manage the official contact details for Hatmee IT Academy.", path: "/admin/contact-settings", noindex: true }),
  loader: ({ context }) => context.queryClient.ensureQueryData(siteSettingsQuery()),
  component: ContactSettingsPage,
});

function ContactSettingsPage() {
  const { data: settings } = useSuspenseQuery(siteSettingsQuery());
  const socialOf = (v: unknown) => { const o = (v ?? {}) as Record<string, string>; return { facebook: o.facebook ?? "", youtube: o.youtube ?? "", instagram: o.instagram ?? "", linkedin: o.linkedin ?? "", tiktok: o.tiktok ?? "" }; };
  const qc = useQueryClient();
  const save = useServerFn(updateContactSettings);
  const form = useForm<ContactSettingsInput>({
    resolver: zodResolver(contactSettingsSchema),
    defaultValues: { contact_email: settings.contact_email ?? "", contact_phone: settings.contact_phone ?? "", address: settings.address ?? "", contact_page: resolveContactPage(settings.contact_page), social_links: socialOf(settings.social_links) },
  });
  const mutation = useMutation({
    mutationFn: (data: ContactSettingsInput) => save({ data }),
    onSuccess: async (row) => {
      qc.setQueryData(queryKeys.siteSettings, row);
      form.reset({ contact_email: row.contact_email ?? "", contact_phone: row.contact_phone ?? "", address: row.address ?? "", contact_page: resolveContactPage(row.contact_page), social_links: socialOf(row.social_links) });
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.siteSettings }),
        qc.invalidateQueries({ queryKey: queryKeys.auditLogs }),
      ]);
      toast.success("Contact settings saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const errors = form.formState.errors;
  return <div className="max-w-3xl">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">Contact settings</h1>
      <Button asChild variant="outline" size="sm"><Link to="/contact">Contact page<ArrowUpRight className="ml-2 h-4 w-4" /></Link></Button>
    </div>
    <form method="post" onSubmit={form.handleSubmit((values) => mutation.mutate(values))} noValidate className="mt-8 space-y-6">
      <div className="space-y-2">
        <Label htmlFor="contact_email" className="flex items-center gap-2"><Mail className="h-4 w-4 text-primary" />Official email</Label>
        <Input id="contact_email" type="email" autoComplete="email" maxLength={255} {...form.register("contact_email")} />
        {errors.contact_email && <p className="text-xs text-destructive">{errors.contact_email.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="contact_phone" className="flex items-center gap-2"><Phone className="h-4 w-4 text-primary" />Official phone</Label>
        <Input id="contact_phone" type="tel" autoComplete="tel" maxLength={40} {...form.register("contact_phone")} />
        {errors.contact_phone && <p className="text-xs text-destructive">{errors.contact_phone.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="address" className="flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" />Official address</Label>
        <Textarea id="address" autoComplete="street-address" rows={4} maxLength={400} {...form.register("address")} />
        {errors.address && <p className="text-xs text-destructive">{errors.address.message}</p>}
      </div>
      <section className="border-t border-border pt-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Share2 className="h-4 w-4 text-primary" />Social media links</h2>
        <p className="mt-1 text-sm text-muted-foreground">Shown as icons in the website footer and at the bottom of every email. Leave a field empty to hide that icon. WhatsApp comes from Live support settings.</p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {([["facebook", "Facebook"], ["youtube", "YouTube"], ["instagram", "Instagram"], ["linkedin", "LinkedIn"], ["tiktok", "TikTok"]] as const).map(([k, label]) => <div key={k} className="space-y-2">
            <Label htmlFor={`social_${k}`}>{label}</Label>
            <Input id={`social_${k}`} type="url" inputMode="url" placeholder={`https://${k}.com/…`} maxLength={300} {...form.register(`social_links.${k}`)} />
            {errors.social_links?.[k] && <p className="text-xs text-destructive">{errors.social_links[k]?.message}</p>}
          </div>)}
        </div>
      </section>
      <section className="border-t border-border pt-6">
        <h2 className="text-lg font-semibold">Contact page content</h2>
        <Accordion type="multiple" className="mt-3">
          {contactPageGroups.map((group) => <AccordionItem key={group.title} value={group.title}>
            <AccordionTrigger>{group.title}</AccordionTrigger>
            <AccordionContent><div className="grid gap-5 sm:grid-cols-2">
              {group.fields.map((key) => <div key={key} className={`space-y-2 ${/intro|text|description|note/.test(key) ? "sm:col-span-2" : ""}`}>
                <Label htmlFor={`contact_page.${key}`} className="capitalize">{key.replace(/^category_/, "").replaceAll("_", " ")}</Label>
                {/intro|text|description|note/.test(key)
                  ? <Textarea id={`contact_page.${key}`} rows={3} maxLength={1200} {...form.register(`contact_page.${key}`)} />
                  : <Input id={`contact_page.${key}`} maxLength={1200} {...form.register(`contact_page.${key}`)} />}
                {errors.contact_page?.[key] && <p className="text-xs text-destructive">{errors.contact_page[key]?.message}</p>}
              </div>)}
            </div></AccordionContent>
          </AccordionItem>)}
        </Accordion>
      </section>
      <div className="scroll-surface sticky bottom-0 flex flex-wrap gap-3 border-t border-border py-4">
        <Button type="submit" disabled={mutation.isPending}><Save className="mr-2 h-4 w-4" />{mutation.isPending ? "Saving…" : "Save contact settings"}</Button>
        <Button type="button" variant="outline" disabled={mutation.isPending || !form.formState.isDirty} onClick={() => form.reset()}>Discard changes</Button>
      </div>
    </form>
  </div>;
}