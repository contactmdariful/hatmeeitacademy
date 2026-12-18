import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery } from "@/lib/integrations.functions";
import { ProviderPanel, Section, SettingsHeader, TagIdForm } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/tracking/google")({
  head: () => seoHead({ title: "Google tracking", description: "GA4, Google Tag Manager and Google Ads conversions.", path: "/admin/tracking/google", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(cq.tracking()), context.queryClient.ensureQueryData(integrationsQuery())]),
  component: () => <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Google tracking" description="Analytics, Tag Manager and Google Ads purchase conversions." />
    <TagIdForm title="GA4 & Tag Manager" description="Create the GA4 property, copy its Measurement ID (G-XXXXXXX) and paste it here — every event below starts flowing, nothing else to install. Loads only after the visitor allows analytics." fields={[{ key: "ga4_id", label: "GA4 Measurement ID", placeholder: "G-XXXXXXX" }, { key: "gtm_id", label: "Google Tag Manager ID", placeholder: "GTM-XXXXXX" }]} />
    <TagIdForm title="Google Ads conversion" description="Fires a conversion with the order value on the paid-order receipt page. Find both values in Google Ads → Goals → Conversions → Tag setup." fields={[{ key: "google_ads_id", label: "Conversion ID", placeholder: "AW-123456789" }, { key: "google_ads_label", label: "Purchase conversion label", placeholder: "AbCdEfGh123" }]} />
    <ProviderPanel k="ga4" title="GA4 Measurement Protocol (server)" settingLabel="GA4 ID" note="Verified purchases are also sent from the server. Google offers no credential check for the API secret, so confirm events in GA4 → Admin → DebugView." />
    <Section title="Enhanced conversions" description="Not enabled. It would send hashed customer email to Google and needs explicit consent wording; ask if you want it added." ><span /></Section>
  </div>,
});
