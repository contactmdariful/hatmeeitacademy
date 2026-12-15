import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery, providerDetailsQuery } from "@/lib/integrations.functions";
import { DeliveryLog, ProviderPanel, Section, SettingsHeader, TemplateList } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/email-settings")({
  head: () => seoHead({ title: "Email settings", description: "Email provider, sender, templates and delivery log.", path: "/admin/email-settings", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(integrationsQuery()), context.queryClient.ensureQueryData(cq.admin()), context.queryClient.ensureQueryData(providerDetailsQuery())]),
  component: EmailSettings,
});

function EmailSettings() {
  const { data: d } = useSuspenseQuery(providerDetailsQuery());
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Email settings" description="Transactional email for sign-up, payments and support. Credentials live in the secure secrets store and are never sent to the browser." />
    <Section title="Active provider" description="Choose which service sends email.">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex cursor-default gap-3 rounded-lg border border-primary/60 bg-primary/5 p-4"><input type="radio" checked readOnly className="mt-1 accent-[hsl(var(--primary))]" aria-label="Resend API" /><span><span className="block font-medium">Resend API</span><span className="text-xs text-muted-foreground">Active. Sends over HTTPS.</span></span></label>
        <label className="flex gap-3 rounded-lg border border-border p-4 opacity-70"><input type="radio" disabled className="mt-1" aria-label="Custom SMTP" /><span><span className="block font-medium">Custom SMTP</span><span className="text-xs text-muted-foreground">Unavailable: this hosting cannot open direct SMTP connections. It needs an SMTP provider with an HTTPS sending API.</span></span></label>
      </div>
    </Section>
    <Section title="Sender identity" description="The From address must belong to a domain verified in your Resend account, otherwise Resend only delivers to the account owner.">
      <p className="text-sm">From: <span className="font-medium">{d.emailFrom ?? "not set (EMAIL_FROM)"}</span></p>
    </Section>
    <ProviderPanel k="email" title="Resend connection" note="Run test sends a real email to your own admin address." />
    <TemplateList channel="email" />
    <DeliveryLog channel="email" />
  </div>;
}
