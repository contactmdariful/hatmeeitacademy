import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seo";
import { cq } from "@/lib/comms.functions";
import { integrationsQuery } from "@/lib/integrations.functions";
import { ProviderPanel, SettingsHeader, TagIdForm } from "@/components/admin/settings/parts";

export const Route = createFileRoute("/_authenticated/admin/tracking/tiktok")({
  head: () => seoHead({ title: "TikTok tracking", description: "TikTok Pixel and Events API.", path: "/admin/tracking/tiktok", noindex: true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(cq.tracking()), context.queryClient.ensureQueryData(integrationsQuery())]),
  component: () => <div className="mx-auto max-w-4xl space-y-5">
    <SettingsHeader title="TikTok tracking" description="Measure visits and purchases from TikTok ads." />
    <TagIdForm title="TikTok Pixel" description="The Pixel ID is public and loads only after consent." fields={[{ key: "tiktok_pixel_id", label: "TikTok Pixel ID", placeholder: "CXXXXXXXXXXXXXXX" }]} />
    <ProviderPanel k="tiktok" title="Events API (server)" settingLabel="Pixel ID" note="Verified purchases are sent from the server as CompletePayment with the browser's event ID. To test, copy the code from TikTok Events Manager → Test events." />
  </div>,
});
