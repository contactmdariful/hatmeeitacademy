import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery } from "@/lib/integrations.functions";
import { ProviderPanel, SettingsHeader, TagIdForm } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/tracking/meta")({
  head: () => seoHead({ title: "Meta tracking", description: "Facebook & Instagram Pixel and Conversions API.", path: "/admin/tracking/meta", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(cq.tracking()), context.queryClient.ensureQueryData(integrationsQuery())]),
  component: () => <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="Meta tracking" description="One Pixel measures visits and purchases for both Facebook and Instagram ads." />
    <TagIdForm title="Meta Pixel" description="The Pixel ID is public and loads in visitors' browsers only after consent. Browser events always count. While a test event code is saved, ALL server events (including real purchases) go only to Events Manager → Test events and are not counted. Use it only for a quick test, then clear it." fields={[{ key: "meta_pixel_id", label: "Meta Pixel ID", placeholder: "1234567890123456" }, { key: "meta_test_event_code", label: "Test event code (temporary)", placeholder: "TEST12345" }]} />
    <ProviderPanel k="meta" title="Conversions API (server)" settingLabel="Pixel ID" note="Verified purchases are also sent from the server with the same event ID as the browser, so Meta counts them once. To test, open Events Manager → Test events, copy the test code and run the test." />
  </div>,
});
