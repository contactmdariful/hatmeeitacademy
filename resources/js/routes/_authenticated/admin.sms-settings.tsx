import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery } from "@/lib/integrations.functions";
import { DeliveryLog, ProviderPanel, SettingsHeader, TemplateList } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/sms-settings")({
  head: () => seoHead({ title: "SMS settings", description: "BulkSMS BD connection, templates and delivery log.", path: "/admin/sms-settings", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(integrationsQuery()), context.queryClient.ensureQueryData(cq.admin())]),
  component: () => <div className="mx-auto max-w-5xl space-y-5">
    <SettingsHeader title="SMS settings" description="BulkSMS BD sends SMS for sign-up, payments and support replies. The API key and sender ID are stored in the secure secrets store." />
    <ProviderPanel k="sms" title="BulkSMS BD connection" note="Run test sends one real SMS to the number you enter and uses SMS credit. The sender ID must be approved by BulkSMS BD." />
    <TemplateList channel="sms" />
    <DeliveryLog channel="sms" />
  </div>,
});
