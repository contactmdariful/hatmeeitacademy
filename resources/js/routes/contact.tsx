import { createFileRoute, Link } from "@tanstack/react-router";
import { track } from "@/components/site/Tracking";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { toast } from "sonner";
import { Mail, MapPin, Phone, CheckCircle2, LifeBuoy, ArrowUpRight, ArrowRight, Send, ShieldCheck, MessageSquare, MessageCircle } from "lucide-react";
import { inquiryCategories } from "@/lib/contact-rules";
import { resolveContactPage } from "@/lib/contact-page";
import { z } from "zod";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Logo } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { submitContact } from "@/lib/public.functions";
import { contactSchema } from "@/lib/contact-rules";
import { siteSettingsQuery } from "@/lib/site.functions";
import { supportConfig } from "@/lib/live-support-admin.functions";
import { whatsappLink } from "@/lib/live-support-rules";
import { seoHead } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  loader: ({ context }) => context.queryClient.ensureQueryData(siteSettingsQuery()),
  head: ({ loaderData }) => {
    const content = resolveContactPage(loaderData?.contact_page);
    return seoHead({ title: content.seo_title, description: content.seo_description, path: "/contact" });
  },
  component: ContactPage,
});
type V = z.input<typeof contactSchema>;

function ContactPage() {
  const { data: s } = useSuspenseQuery(siteSettingsQuery());
  const { data: support } = useQuery({ queryKey: ["public", "support-config"], queryFn: () => supportConfig() });
  const c = resolveContactPage(s.contact_page);
  const wa = support ? whatsappLink(support.whatsapp_number, support.whatsapp_message) : null;
  const send = useServerFn(submitContact);
  const [reference, setReference] = useState("");
  const form = useForm<V>({ resolver: zodResolver(contactSchema), defaultValues: { category: "general", phone: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    try {
      const row = await send({ data: v });
      track("Contact", { content_name: "contact_form" });
      setReference(row.id.slice(0, 8).toUpperCase());
      form.reset();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not send your message. Please try again."); }
  });
  const errs = form.formState.errors;
  const details = [
    { icon: Mail, label: c.email_label, value: s.contact_email, href: s.contact_email ? `mailto:${s.contact_email}` : undefined },
    { icon: Phone, label: c.phone_label, value: s.contact_phone, href: s.contact_phone ? `tel:${s.contact_phone}` : undefined },
    { icon: MessageCircle, label: c.whatsapp_label, value: support?.whatsapp_number ? `+${support.whatsapp_number}` : undefined, href: wa ?? undefined },
    { icon: MapPin, label: c.address_label, value: s.address, href: undefined },
  ];
  return <PublicLayout>
    <section className="relative overflow-hidden border-b border-border bg-stage">
      {s.logo_url && <img src={s.logo_url} alt="" aria-hidden="true" className="pointer-events-none absolute -right-8 top-8 h-64 w-96 object-contain opacity-[0.035]" />}
      <div className="relative mx-auto max-w-6xl px-5 py-12 sm:px-6 sm:py-16">
        <p className="flex items-center gap-2 text-xs font-semibold text-primary"><span className="h-1.5 w-1.5 rounded-full bg-primary" />{c.eyebrow}</p>
        <h1 className="mt-4 max-w-3xl break-words text-4xl font-extrabold leading-tight sm:text-5xl">{c.title}</h1>
        <p className="mt-5 max-w-2xl whitespace-pre-line break-words text-base leading-relaxed text-muted-foreground sm:text-lg">{c.intro}</p>
      </div>
    </section>
    <section className="bg-section">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16 lg:py-16">
        <aside className="order-2 min-w-0 lg:order-1">
          <h2 className="text-2xl font-bold">{c.details_title}</h2>
          <p className="mt-2 break-words text-sm text-muted-foreground">{c.details_intro}</p>
          <div className="mt-7 divide-y divide-border">
            {details.filter((detail) => detail.value).map(({ icon: Icon, label, value, href }) => {
              const content = <><span className="icon-warm flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/15 text-primary"><Icon className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">{label}</span><span className="mt-1 block whitespace-pre-line break-words text-sm font-medium [overflow-wrap:anywhere]">{value}</span></span>{href && <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />}</>;
              return href ? <a key={label} href={href} className="group flex items-center gap-4 py-5 transition-colors hover:text-primary">{content}</a> : <div key={label} className="flex items-start gap-4 py-5">{content}</div>;
            })}
          </div>
          <div className="mt-8 border-t border-border pt-7">
            <LifeBuoy className="h-6 w-6 text-primary" />
            <h3 className="mt-3 break-words text-lg font-semibold">{c.support_title}</h3>
            <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">{c.support_text}</p>
            <Button asChild variant="outline" className="mt-4 h-auto min-h-10 max-w-full whitespace-normal text-left"><Link to="/support">{c.support_button}<ArrowRight className="h-4 w-4 shrink-0" /></Link></Button>
          </div>
          <div className="mt-8 border-t border-border pt-6 opacity-70"><Logo logoUrl={s.logo_url} name={s.site_name} imgClassName="h-10" /></div>
        </aside>
        <div className="order-1 min-w-0 self-start overflow-hidden rounded-2xl border border-primary/20 bg-card surface-glass shadow-glow lg:order-2">
          <div className="h-1 bg-gradient-cta" />
          {reference ? <div role="status" aria-live="polite" className="p-6 sm:p-9">
            <span className="icon-warm flex h-16 w-16 items-center justify-center rounded-2xl"><CheckCircle2 className="h-8 w-8 text-primary" /></span>
            <h2 className="mt-6 break-words text-2xl font-bold">{c.success_title}</h2>
            <p className="mt-3 break-words text-muted-foreground">{c.success_text}</p>
            <div className="mt-6 border-y border-border py-4"><p className="text-xs text-muted-foreground">{c.reference_label}</p><p className="mt-1 font-mono text-lg text-primary">{reference}</p></div>
            <Button className="mt-7 h-auto min-h-11 max-w-full whitespace-normal" variant="outline" onClick={() => setReference("")}>{c.another_label}<ArrowRight className="h-4 w-4 shrink-0" /></Button>
          </div> : <form method="post" onSubmit={onSubmit} className="space-y-5 p-6 sm:p-8" noValidate>
            <div className="mb-7 flex items-start gap-3"><MessageSquare className="mt-1 h-6 w-6 shrink-0 text-primary" /><div className="min-w-0"><h2 className="break-words text-2xl font-bold">{c.form_title}</h2><p className="mt-1 break-words text-sm text-muted-foreground">{c.form_intro}</p></div></div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="name">{c.name_label}</Label><Input id="name" placeholder={c.name_placeholder} maxLength={100} autoComplete="name" aria-invalid={!!errs.name} {...form.register("name")} />{errs.name && <p role="alert" className="text-xs text-destructive">{errs.name.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="email">{c.email_field_label}</Label><Input id="email" type="email" placeholder={c.email_placeholder} maxLength={255} autoComplete="email" aria-invalid={!!errs.email} {...form.register("email")} />{errs.email && <p role="alert" className="text-xs text-destructive">{errs.email.message}</p>}</div>
              <div className="space-y-2"><Label htmlFor="phone">{c.phone_field_label}</Label><Input id="phone" type="tel" placeholder={c.phone_placeholder} maxLength={30} autoComplete="tel" {...form.register("phone")} /></div>
              <div className="space-y-2"><Label htmlFor="category">{c.category_label}</Label><Select value={form.watch("category") ?? "general"} onValueChange={(value) => { const category = inquiryCategories.find((item) => item === value); if (category) form.setValue("category", category, { shouldDirty: true }); }}><SelectTrigger id="category" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{inquiryCategories.map((category) => <SelectItem key={category} value={category}>{c[`category_${category}`]}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="space-y-2"><Label htmlFor="message">{c.message_label}</Label><Textarea id="message" placeholder={c.message_placeholder} rows={5} maxLength={3000} aria-invalid={!!errs.message} {...form.register("message")} />{errs.message && <p role="alert" className="text-xs text-destructive">{errs.message.message}</p>}</div>
            <Button type="submit" className="h-auto min-h-12 w-full whitespace-normal py-3" disabled={form.formState.isSubmitting}><Send className="h-4 w-4 shrink-0" />{form.formState.isSubmitting ? c.sending_label : c.submit_label}</Button>
            <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /><span className="break-words">{c.privacy_note}</span></p>
          </form>}
        </div>
      </div>
    </section>
  </PublicLayout>;
}
