import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery, providerDetailsQuery } from "@/lib/integrations.functions";
import { DeliveryLog, ProviderPanel, type Preset, Section, SettingsHeader, TemplateList } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/email-settings")({
  head: () => seoHead({ title: "Email settings", description: "Email provider, sender, templates and delivery log.", path: "/admin/email-settings", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(integrationsQuery()), context.queryClient.ensureQueryData(cq.admin()), context.queryClient.ensureQueryData(providerDetailsQuery())]),
  component: EmailSettings,
});

const SMTP_PRESETS: Preset[] = [
  { label: "cPanel mail (SSL 465)", values: { SMTP_PORT: "465", SMTP_ENCRYPTION: "ssl" } },
  { label: "STARTTLS 587", values: { SMTP_PORT: "587", SMTP_ENCRYPTION: "tls" } },
  { label: "Gmail", values: { SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "587", SMTP_ENCRYPTION: "tls" } },
  { label: "Zoho", values: { SMTP_HOST: "smtp.zoho.com", SMTP_PORT: "465", SMTP_ENCRYPTION: "ssl" } },
  { label: "Brevo", values: { SMTP_HOST: "smtp-relay.brevo.com", SMTP_PORT: "587", SMTP_ENCRYPTION: "tls" } },
];

function EmailSettings() {
  const { data: d } = useSuspenseQuery(providerDetailsQuery());
  return <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="Email settings" description="Transactional email for sign-up, payments and support. Credentials live in the secure secrets store and are never sent to the browser." />
    <Section title="Custom SMTP" description="Emails are sent straight through your own SMTP server. You can change the server at any time; the new settings apply to the next email.">
      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div><dt className="inline text-muted-foreground">Server: </dt><dd className="inline font-medium">{d.smtp.host ? `${d.smtp.host}:${d.smtp.port ?? "?"}` : "not set"}</dd></div>
        <div><dt className="inline text-muted-foreground">Encryption: </dt><dd className="inline font-medium">{d.smtp.encryption === "ssl" ? "SSL/TLS" : d.smtp.encryption === "tls" ? "STARTTLS" : d.smtp.encryption === "none" ? "None" : "not set"}</dd></div>
        <div><dt className="inline text-muted-foreground">Username: </dt><dd className="inline font-medium">{d.smtp.username ?? "none (open relay)"}</dd></div>
        <div><dt className="inline text-muted-foreground">Password: </dt><dd className="inline font-medium">{d.smtp.passwordSet ? "saved" : "not set"}</dd></div>
        <div><dt className="inline text-muted-foreground">From: </dt><dd className="inline font-medium">{d.emailFrom ? (d.smtp.fromName ? `${d.smtp.fromName} <${d.emailFrom}>` : d.emailFrom) : "not set"}</dd></div>
        <div><dt className="inline text-muted-foreground">Reply-To: </dt><dd className="inline font-medium">{d.smtp.replyTo ?? "same as From"}</dd></div>
      </dl>
      <p className="text-xs text-muted-foreground">Use a From address on the same domain as the SMTP account, so mail is not marked as spam.</p>
    </Section>
    <ProviderPanel k="email" title="SMTP connection" note="Run test sends a real email to your own admin address. If it fails, the reason from the mail server is shown." presets={SMTP_PRESETS} />
    <TemplateList channel="email" />
    <DeliveryLog channel="email" />
  </div>;
}
